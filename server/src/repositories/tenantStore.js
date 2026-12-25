import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import {
  ADMIN_PERMS,
  ALL_PERMISSIONS,
  MANAGER_PERMS,
  PLAN_SPECS,
  VIEWER_PERMS,
} from '../constants/permissions.js';
import { createSeedDataset } from '../seed/seedData.js';
import { generateRandomHex, sha256, signAccessToken } from '../utils/crypto.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export class TenantIsolationError extends Error {
  constructor(collectionName) {
    super(
      `[TenantIsolationError] Query on "${collectionName}" rejected: missing mandatory tenantId filter.`
    );
    this.name = 'TenantIsolationError';
    this.status = 403;
  }
}

function assertTenantScope(collectionName, tenantId, options = {}) {
  if (options.bypassTenantIsolation === true) return;
  if (!tenantId) {
    throw new TenantIsolationError(collectionName);
  }
}

function sanitizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deriveNameFromEmail(email) {
  const localPart = email.split('@')[0] || 'member';
  return (
    localPart
      .split(/[._-]+/)
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' ') || email
  );
}

function buildDefaultUsageSeries(quota) {
  const dailyBase = Math.max(400, Math.round((quota / 30) * 0.25));
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return days.map((day, idx) => ({
    day,
    requests: Math.round(dailyBase * (idx >= 5 ? 0.72 : 0.92 + idx * 0.04)),
    errors: idx % 2 === 0 ? 2 : 1,
  }));
}

class TenantStore {
  constructor() {
    this.state = null;
    this.mode = 'json';
  }

  async init() {
    if (env.mongodbUri) {
      await mongoose.connect(env.mongodbUri);
      this.mode = 'mongodb';
    }

    if (env.dbFilePath === ':memory:') {
      this.state = createSeedDataset();
      return;
    }

    const dir = path.dirname(env.dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (fs.existsSync(env.dbFilePath)) {
      try {
        const raw = fs.readFileSync(env.dbFilePath, 'utf8');
        this.state = JSON.parse(raw);
        return;
      } catch {
        // Fall through to re-seed if file is corrupted
      }
    }

    this.state = createSeedDataset();
    this.persist();
  }

  ensureLoaded() {
    if (!this.state) {
      this.state = createSeedDataset();
    }
    return this.state;
  }

  persist() {
    if (env.dbFilePath === ':memory:' || !this.state) return;
    const dir = path.dirname(env.dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(env.dbFilePath, JSON.stringify(this.state, null, 2), 'utf8');
  }

  resetDemoData() {
    this.state = createSeedDataset();
    this.persist();
    return { reset: true };
  }

  queryCollection(collectionName, tenantId, predicate = () => true, options = {}) {
    assertTenantScope(collectionName, tenantId, options);
    const db = this.ensureLoaded();
    const list = db[collectionName] || [];
    if (options.bypassTenantIsolation === true) {
      return list.filter(predicate);
    }
    return list.filter((item) => item.tenantId === tenantId && predicate(item));
  }

  appendAudit(tenantId, { actorEmail, actorRole, action, resource, outcome, ipAddress, detail }) {
    assertTenantScope('auditLogs', tenantId);
    const db = this.ensureLoaded();
    const entry = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tenantId,
      actorEmail,
      actorRole: actorRole || 'System',
      action,
      resource,
      outcome,
      ipAddress: ipAddress || '127.0.0.1',
      detail,
      createdAt: new Date().toISOString(),
    };
    db.auditLogs.unshift(entry);
    this.persist();
    return entry;
  }

  findActiveMembershipForAuth(userId, tenantId) {
    assertTenantScope('members', tenantId);
    const db = this.ensureLoaded();
    const user = db.users.find((u) => u.id === userId);
    if (!user) return null;

    const membership = db.members.find(
      (m) => m.tenantId === tenantId && m.userId === userId && m.status === 'active'
    );
    if (!membership) return null;

    const role = db.roles.find((r) => r.id === membership.roleId && r.tenantId === tenantId);
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!role || !tenant) return null;

    return { user, membership, role, tenant };
  }

  buildAuthSession(userId, preferredTenantId) {
    const db = this.ensureLoaded();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new HttpError(404, 'Account not found');

    const userMemberships = this.queryCollection(
      'members',
      null,
      (m) => m.userId === user.id && m.status === 'active',
      { bypassTenantIsolation: true }
    );

    if (userMemberships.length === 0) {
      throw new HttpError(403, 'No active workspace memberships found for this account');
    }

    const workspaces = userMemberships
      .map((m) => {
        const tenant = db.tenants.find((t) => t.id === m.tenantId);
        const role = db.roles.find((r) => r.id === m.roleId && r.tenantId === m.tenantId);
        if (!tenant || !role) return null;
        return {
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantSlug: tenant.slug,
          roleId: role.id,
          roleName: role.name,
          primaryColor: tenant.branding.primaryColor,
          accentColor: tenant.branding.accentColor,
          logoText: tenant.branding.logoText,
        };
      })
      .filter(Boolean);

    const activeMembership =
      (preferredTenantId
        ? userMemberships.find((m) => m.tenantId === preferredTenantId)
        : undefined) || userMemberships[0];

    if (!activeMembership) {
      throw new HttpError(403, 'User does not hold an active membership in the target tenant');
    }

    const activeTenant = db.tenants.find((t) => t.id === activeMembership.tenantId);
    const activeRole = db.roles.find(
      (r) => r.id === activeMembership.roleId && r.tenantId === activeMembership.tenantId
    );
    if (!activeTenant || !activeRole) {
      throw new HttpError(404, 'Active tenant or role configuration missing');
    }

    const now = Math.floor(Date.now() / 1000);
    const claims = {
      sub: user.id,
      email: user.email,
      tenantId: activeTenant.id,
      tenantSlug: activeTenant.slug,
      roleId: activeRole.id,
      roleName: activeRole.name,
      tokenVersion: activeMembership.tokenVersion,
      iat: now,
      exp: now + 900,
    };

    const accessToken = signAccessToken({
      sub: claims.sub,
      email: claims.email,
      tenantId: claims.tenantId,
      tenantSlug: claims.tenantSlug,
      roleId: claims.roleId,
      roleName: claims.roleName,
      tokenVersion: claims.tokenVersion,
    });

    return {
      accessToken,
      claims,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        title: user.title,
        mfaEnabled: Boolean(user.mfaEnabled),
      },
      workspaces,
    };
  }

  login(email, password, workspaceSlug, ipAddress) {
    const db = this.ensureLoaded();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user || !bcrypt.compareSync(String(password || ''), user.passwordHash)) {
      throw new HttpError(401, 'Invalid email or password');
    }

    let preferredTenantId;
    if (workspaceSlug && String(workspaceSlug).trim()) {
      const slug = String(workspaceSlug).trim().toLowerCase();
      const tenant = db.tenants.find((t) => t.slug.toLowerCase() === slug);
      if (!tenant) {
        throw new HttpError(404, `Workspace "${workspaceSlug}" does not exist`);
      }
      const member = this.queryCollection(
        'members',
        tenant.id,
        (m) => m.userId === user.id
      )[0];
      if (!member) {
        throw new HttpError(403, `User is not a member of "${tenant.name}"`);
      }
      if (member.status !== 'active') {
        throw new HttpError(403, `Membership in "${tenant.name}" is ${member.status}`);
      }
      preferredTenantId = tenant.id;
    }

    const session = this.buildAuthSession(user.id, preferredTenantId);
    const activeMember = db.members.find(
      (m) => m.tenantId === session.claims.tenantId && m.userId === user.id
    );
    if (activeMember) {
      activeMember.lastActiveAt = new Date().toISOString();
    }

    this.appendAudit(session.claims.tenantId, {
      actorEmail: session.user.email,
      actorRole: session.claims.roleName,
      action: 'auth:login',
      resource: `Tenant(${session.claims.tenantSlug})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Issued signed JWT v${session.claims.tokenVersion}`,
    });

    return session;
  }

  registerWorkspace(input, ipAddress) {
    const db = this.ensureLoaded();
    const companyName = String(input.companyName || '').trim();
    const slug = sanitizeSlug(input.slug || companyName);
    const adminName = String(input.adminName || '').trim();
    const adminEmail = String(input.adminEmail || '').trim().toLowerCase();
    const password = String(input.password || '');
    const plan = PLAN_SPECS[input.plan] ? input.plan : 'growth';
    const region = String(input.region || 'us-east-1').trim() || 'us-east-1';

    if (!companyName) throw new HttpError(400, 'Company name is required');
    if (!slug || slug.length < 2) {
      throw new HttpError(400, 'Workspace slug must be at least 2 alphanumeric characters');
    }
    if (db.tenants.some((t) => t.slug.toLowerCase() === slug)) {
      throw new HttpError(409, `Workspace slug "${slug}" is already taken`);
    }
    if (!adminName) throw new HttpError(400, 'Admin full name is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      throw new HttpError(400, 'Please enter a valid work email address');
    }
    if (password.length < 8) {
      throw new HttpError(400, 'Password must be at least 8 characters');
    }

    let user = db.users.find((u) => u.email.toLowerCase() === adminEmail);
    if (user) {
      if (!bcrypt.compareSync(password, user.passwordHash)) {
        throw new HttpError(
          409,
          'An account with this email already exists. Enter its existing password or sign in first.'
        );
      }
    } else {
      user = {
        id: `usr_${Date.now()}_${generateRandomHex(3)}`,
        name: adminName,
        email: adminEmail,
        passwordHash: bcrypt.hashSync(password, 10),
        title: 'Workspace Owner',
        mfaEnabled: false,
      };
      db.users.push(user);
    }

    const spec = PLAN_SPECS[plan];
    const tenantId = `ten_${slug.replace(/-/g, '_')}_${generateRandomHex(2)}`;
    const logoText =
      companyName
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'TO';

    const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(input.primaryColor || '')
      ? input.primaryColor
      : '#0F172A';
    const accentColor = /^#[0-9A-Fa-f]{6}$/.test(input.accentColor || '')
      ? input.accentColor
      : '#0284C7';

    const tenant = {
      id: tenantId,
      name: companyName,
      slug,
      plan,
      status: 'active',
      seatsLimit: spec.seats,
      apiQuotaMonthly: spec.quota,
      apiCallsUsed: 1240,
      monthlySpendUsd: spec.spend,
      activeDeployments: 2,
      p95LatencyMs: 38,
      uptimePct: 99.99,
      region,
      branding: {
        companyName,
        tagline: 'Isolated Multi-Tenant Workspace',
        customDomain: `portal.${slug}.example`,
        supportEmail: `support@${slug}.example`,
        logoText,
        logoUrl: '',
        primaryColor,
        accentColor,
        surfaceTheme: 'light',
        radius: 'soft',
      },
      usageSeries: buildDefaultUsageSeries(spec.quota),
    };
    db.tenants.push(tenant);

    const adminRoleId = `rol_${slug}_admin_${generateRandomHex(2)}`;
    const managerRoleId = `rol_${slug}_manager_${generateRandomHex(2)}`;
    const viewerRoleId = `rol_${slug}_viewer_${generateRandomHex(2)}`;

    db.roles.push(
      {
        id: adminRoleId,
        tenantId,
        name: 'Admin',
        description:
          'Full tenant control including RBAC, white-labeling, billing, and isolation audits.',
        isSystem: true,
        permissions: [...ADMIN_PERMS],
      },
      {
        id: managerRoleId,
        tenantId,
        name: 'Manager',
        description:
          'Manage team members, invitations, branding, and API keys without billing or role deletion.',
        isSystem: true,
        permissions: [...MANAGER_PERMS],
      },
      {
        id: viewerRoleId,
        tenantId,
        name: 'Viewer',
        description:
          'Read-only access to dashboards, member directory, and billing usage summaries.',
        isSystem: true,
        permissions: [...VIEWER_PERMS],
      }
    );

    const nowIso = new Date().toISOString();
    db.members.push({
      id: `mem_${Date.now()}_${generateRandomHex(2)}`,
      tenantId,
      userId: user.id,
      name: adminName,
      email: adminEmail,
      title: 'Workspace Owner',
      roleId: adminRoleId,
      status: 'active',
      tokenVersion: 1,
      lastActiveAt: nowIso,
      joinedAt: nowIso,
    });

    db.invoices.unshift({
      id: `INV-${slug.toUpperCase().slice(0, 4)}-${new Date().getFullYear()}`,
      tenantId,
      period: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      amountUsd: spec.spend,
      status: 'paid',
      issuedAt: nowIso,
    });

    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: adminEmail,
      actorRole: 'Admin',
      action: 'tenant:provision',
      resource: `Tenant(${slug})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Provisioned isolated workspace on ${plan.toUpperCase()} plan in ${region}`,
    });

    return this.buildAuthSession(user.id, tenantId);
  }

  switchTenant(userId, targetTenantId, ipAddress) {
    const session = this.buildAuthSession(userId, targetTenantId);
    this.appendAudit(session.claims.tenantId, {
      actorEmail: session.user.email,
      actorRole: session.claims.roleName,
      action: 'auth:switch_tenant',
      resource: `Tenant(${session.claims.tenantSlug})`,
      outcome: 'allowed',
      ipAddress,
      detail: 'Switched active tenant context via verified Membership',
    });
    return session;
  }

  getPortalBranding(slug) {
    const db = this.ensureLoaded();
    const normalized = String(slug || '').trim().toLowerCase();
    const tenant = db.tenants.find((t) => t.slug.toLowerCase() === normalized);
    if (!tenant) {
      throw new HttpError(404, `Workspace "${slug}" not found`);
    }
    return {
      tenantId: tenant.id,
      tenantName: tenant.name,
      slug: tenant.slug,
      plan: tenant.plan,
      branding: tenant.branding,
    };
  }

  listPublicTenants() {
    const db = this.ensureLoaded();
    return db.tenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
    }));
  }

  verifyInvitationToken(rawToken) {
    const db = this.ensureLoaded();
    const token = String(rawToken || '').trim();
    if (!token) throw new HttpError(400, 'Invitation token is required');

    const tokenHash = sha256(token);
    const inv = this.queryCollection(
      'invitations',
      null,
      (i) => i.tokenHash === tokenHash,
      { bypassTenantIsolation: true }
    )[0];

    if (!inv) {
      throw new HttpError(404, 'Invitation token is invalid or does not exist');
    }
    if (inv.status !== 'pending') {
      throw new HttpError(410, `This invitation has already been ${inv.status}`);
    }
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      inv.status = 'expired';
      this.persist();
      throw new HttpError(410, 'This invitation token has expired');
    }

    const tenant = db.tenants.find((t) => t.id === inv.tenantId);
    const role = db.roles.find((r) => r.id === inv.roleId && r.tenantId === inv.tenantId);
    if (!tenant || !role) {
      throw new HttpError(404, 'Target workspace or role no longer exists');
    }

    const existingUser = db.users.some(
      (u) => u.email.toLowerCase() === inv.email.toLowerCase()
    );

    return {
      invitationId: inv.id,
      email: inv.email,
      roleName: role.name,
      invitedByEmail: inv.invitedByEmail,
      expiresAt: inv.expiresAt,
      existingUser,
      tenant: {
        tenantId: tenant.id,
        tenantName: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
        branding: tenant.branding,
      },
    };
  }

  acceptInvitationToken(input, ipAddress) {
    const db = this.ensureLoaded();
    const token = String(input.token || '').trim();
    const name = String(input.name || '').trim();
    const password = String(input.password || '');
    const title = String(input.title || '').trim() || 'Workspace Member';

    if (!token) throw new HttpError(400, 'Invitation token is required');
    const tokenHash = sha256(token);
    const inv = this.queryCollection(
      'invitations',
      null,
      (i) => i.tokenHash === tokenHash,
      { bypassTenantIsolation: true }
    )[0];

    if (!inv || inv.status !== 'pending') {
      throw new HttpError(404, 'Pending invitation not found or already used');
    }
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      inv.status = 'expired';
      this.persist();
      throw new HttpError(410, 'Invitation token has expired');
    }

    const tenant = db.tenants.find((t) => t.id === inv.tenantId);
    const role = db.roles.find((r) => r.id === inv.roleId && r.tenantId === inv.tenantId);
    if (!tenant || !role) throw new HttpError(404, 'Workspace or role not found');

    let user = db.users.find((u) => u.email.toLowerCase() === inv.email.toLowerCase());
    if (user) {
      if (!bcrypt.compareSync(password, user.passwordHash)) {
        throw new HttpError(401, 'Incorrect password for existing account');
      }
    } else {
      if (!name) throw new HttpError(400, 'Full name is required');
      if (password.length < 8) {
        throw new HttpError(400, 'Password must be at least 8 characters');
      }
      user = {
        id: `usr_${Date.now()}_${generateRandomHex(3)}`,
        name,
        email: inv.email.toLowerCase(),
        passwordHash: bcrypt.hashSync(password, 10),
        title,
        mfaEnabled: false,
      };
      db.users.push(user);
    }

    const nowIso = new Date().toISOString();
    const pendingMember = this.queryCollection(
      'members',
      tenant.id,
      (m) => m.email.toLowerCase() === inv.email.toLowerCase()
    )[0];

    if (pendingMember) {
      pendingMember.userId = user.id;
      pendingMember.name = name || pendingMember.name || user.name;
      pendingMember.title = title || pendingMember.title;
      pendingMember.roleId = inv.roleId;
      pendingMember.status = 'active';
      pendingMember.lastActiveAt = nowIso;
    } else {
      const currentCount = this.queryCollection('members', tenant.id).length;
      if (currentCount >= tenant.seatsLimit) {
        throw new HttpError(
          409,
          `Seat limit (${tenant.seatsLimit}) reached. Ask an admin to upgrade the plan.`
        );
      }
      db.members.unshift({
        id: `mem_${Date.now()}_${generateRandomHex(2)}`,
        tenantId: tenant.id,
        userId: user.id,
        name: name || user.name,
        email: inv.email.toLowerCase(),
        title,
        roleId: inv.roleId,
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: nowIso,
        joinedAt: nowIso,
      });
    }

    inv.status = 'accepted';
    this.persist();

    this.appendAudit(tenant.id, {
      actorEmail: user.email,
      actorRole: role.name,
      action: 'users:accept_invite',
      resource: user.email,
      outcome: 'allowed',
      ipAddress,
      detail: `Accepted invitation token and activated ${role.name} membership`,
    });

    return this.buildAuthSession(user.id, tenant.id);
  }

  getTenantSnapshot(tenantId) {
    assertTenantScope('snapshot', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new HttpError(404, 'Tenant not found');

    return {
      tenant,
      roles: this.queryCollection('roles', tenantId),
      members: this.queryCollection('members', tenantId),
      invitations: this.queryCollection('invitations', tenantId).map(
        ({ tokenHash: _hidden, ...safeInv }) => safeInv
      ),
      apiKeys: this.queryCollection('apiKeys', tenantId).map(
        ({ keyHash: _hidden, ...safeKey }) => safeKey
      ),
      invoices: this.queryCollection('invoices', tenantId),
      auditLogs: this.queryCollection('auditLogs', tenantId),
    };
  }

  updateBranding(tenantId, actor, branding, ipAddress) {
    assertTenantScope('tenants', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new HttpError(404, 'Tenant not found');

    tenant.branding = {
      ...tenant.branding,
      ...branding,
      companyName: String(branding.companyName || tenant.branding.companyName).trim(),
      logoText: String(branding.logoText || tenant.branding.logoText)
        .trim()
        .slice(0, 4)
        .toUpperCase(),
    };
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'branding:write',
      resource: `TenantBranding(${tenant.slug})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Updated brand colors (${tenant.branding.primaryColor} / ${tenant.branding.accentColor}) & domain`,
    });

    return tenant.branding;
  }

  simulateTraffic(tenantId, actor, requestsCount = 1250, ipAddress) {
    assertTenantScope('tenants', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new HttpError(404, 'Tenant not found');

    const delta = Math.max(100, Math.min(25000, Number(requestsCount) || 1250));
    const errDelta = Math.max(0, Math.round(delta * 0.0012));
    tenant.apiCallsUsed = Math.min(tenant.apiQuotaMonthly, tenant.apiCallsUsed + delta);
    if (tenant.usageSeries.length > 0) {
      const last = tenant.usageSeries[tenant.usageSeries.length - 1];
      last.requests += delta;
      last.errors += errDelta;
    }
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'telemetry:ingest',
      resource: `Gateway(${tenant.slug})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Recorded ${delta.toLocaleString()} API requests (${errDelta} errors)`,
    });

    return tenant;
  }

  updateAccountProfile(userId, tenantId, updates, ipAddress) {
    assertTenantScope('members', tenantId);
    const db = this.ensureLoaded();
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new HttpError(404, 'User not found');

    const name = String(updates.name || '').trim();
    const title = String(updates.title || '').trim() || user.title;
    if (!name) throw new HttpError(400, 'Display name is required');

    let rotated = false;
    if (updates.newPassword) {
      if (!updates.currentPassword || !bcrypt.compareSync(updates.currentPassword, user.passwordHash)) {
        throw new HttpError(401, 'Current password is incorrect');
      }
      if (String(updates.newPassword).length < 8) {
        throw new HttpError(400, 'New password must be at least 8 characters');
      }
      user.passwordHash = bcrypt.hashSync(String(updates.newPassword), 10);
      rotated = true;
    }

    user.name = name;
    user.title = title;
    user.mfaEnabled = Boolean(updates.mfaEnabled);

    const memberships = this.queryCollection(
      'members',
      null,
      (m) => m.userId === userId,
      { bypassTenantIsolation: true }
    );
    for (const m of memberships) {
      m.name = name;
      if (m.tenantId === tenantId) {
        m.title = title;
      }
      if (rotated) {
        m.tokenVersion += 1;
      }
    }

    this.persist();

    const activeMember = memberships.find((m) => m.tenantId === tenantId);
    const role = activeMember
      ? db.roles.find((r) => r.id === activeMember.roleId && r.tenantId === tenantId)
      : null;

    this.appendAudit(tenantId, {
      actorEmail: user.email,
      actorRole: role?.name || 'Member',
      action: rotated ? 'account:password_change' : 'account:profile_update',
      resource: user.email,
      outcome: 'allowed',
      ipAddress,
      detail: rotated
        ? 'Updated profile & password; rotated tokenVersion across memberships'
        : `Updated profile (${name} · MFA ${user.mfaEnabled ? 'enabled' : 'disabled'})`,
    });

    return this.buildAuthSession(userId, tenantId);
  }

  rotateUserSessions(userId, tenantId, ipAddress) {
    assertTenantScope('members', tenantId);
    const db = this.ensureLoaded();
    const member = this.queryCollection(
      'members',
      tenantId,
      (m) => m.userId === userId && m.status === 'active'
    )[0];
    if (!member) throw new HttpError(404, 'Active membership not found');

    member.tokenVersion += 1;
    this.persist();

    const role = db.roles.find((r) => r.id === member.roleId && r.tenantId === tenantId);
    this.appendAudit(tenantId, {
      actorEmail: member.email,
      actorRole: role?.name || 'Member',
      action: 'auth:rotate_sessions',
      resource: member.email,
      outcome: 'allowed',
      ipAddress,
      detail: `Rotated tokenVersion to v${member.tokenVersion}; prior JWTs invalidated`,
    });

    return this.buildAuthSession(userId, tenantId);
  }

  inviteUser(tenantId, actor, { email, roleId, name }, ipAddress) {
    assertTenantScope('invitations', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new HttpError(404, 'Tenant not found');

    const targetRole = this.queryCollection('roles', tenantId, (r) => r.id === roleId)[0];
    if (!targetRole) throw new HttpError(400, 'Invalid role for active tenant');

    const normalized = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new HttpError(400, 'Please enter a valid email address');
    }

    const existingMembers = this.queryCollection('members', tenantId);
    if (existingMembers.length >= tenant.seatsLimit) {
      throw new HttpError(
        409,
        `Seat limit (${tenant.seatsLimit}) reached. Upgrade plan to invite more members.`
      );
    }

    const alreadyMember = existingMembers.some(
      (m) => m.email.toLowerCase() === normalized
    );
    if (alreadyMember) {
      throw new HttpError(
        409,
        'User is already an active, pending, or suspended member of this tenant'
      );
    }

    const rawToken = `tos_inv_${generateRandomHex(16)}`;
    const nowIso = new Date().toISOString();
    const invitation = {
      id: `inv_${Date.now()}_${generateRandomHex(2)}`,
      tenantId,
      email: normalized,
      roleId,
      invitedByEmail: actor.email,
      tokenPreview: `${rawToken.slice(0, 12)}...${rawToken.slice(-4)}`,
      tokenHash: sha256(rawToken),
      status: 'pending',
      expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
      createdAt: nowIso,
    };

    const pendingMember = {
      id: `mem_inv_${Date.now()}_${generateRandomHex(2)}`,
      tenantId,
      userId: `usr_pending_${Date.now()}`,
      name: String(name || '').trim() || deriveNameFromEmail(normalized),
      email: normalized,
      title: 'Invited Member',
      roleId,
      status: 'pending',
      tokenVersion: 1,
      lastActiveAt: nowIso,
      joinedAt: nowIso,
    };

    db.invitations.unshift(invitation);
    db.members.unshift(pendingMember);
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:invite',
      resource: normalized,
      outcome: 'allowed',
      ipAddress,
      detail: `Created 7-day SHA-256 hashed invitation as ${targetRole.name}`,
    });

    const { tokenHash: _hidden, ...safeInvitation } = invitation;
    return { invitation: safeInvitation, rawToken };
  }

  revokeInvitation(tenantId, actor, invitationId, ipAddress) {
    assertTenantScope('invitations', tenantId);
    const db = this.ensureLoaded();
    const inv = this.queryCollection('invitations', tenantId, (i) => i.id === invitationId)[0];
    if (!inv) throw new HttpError(404, 'Invitation not found in this tenant');

    inv.status = 'revoked';
    db.members = db.members.filter(
      (m) =>
        !(
          m.tenantId === tenantId &&
          m.email.toLowerCase() === inv.email.toLowerCase() &&
          m.status === 'pending'
        )
    );
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:revoke_invite',
      resource: inv.email,
      outcome: 'allowed',
      ipAddress,
      detail: 'Revoked pending workspace invitation',
    });
  }

  acceptInvitationById(tenantId, actor, invitationId, ipAddress) {
    assertTenantScope('invitations', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    const inv = this.queryCollection('invitations', tenantId, (i) => i.id === invitationId)[0];
    if (!inv || inv.status !== 'pending') {
      throw new HttpError(404, 'Pending invitation not found');
    }

    const existingPending = this.queryCollection(
      'members',
      tenantId,
      (m) => m.email.toLowerCase() === inv.email.toLowerCase() && m.status === 'pending'
    )[0];

    let memberRecord;
    if (existingPending) {
      existingPending.status = 'active';
      existingPending.title = 'Workspace Member';
      existingPending.lastActiveAt = new Date().toISOString();
      memberRecord = existingPending;
    } else {
      const currentCount = this.queryCollection('members', tenantId).length;
      if (currentCount >= tenant.seatsLimit) {
        throw new HttpError(
          409,
          `Seat limit (${tenant.seatsLimit}) reached. Upgrade plan to add more members.`
        );
      }
      memberRecord = {
        id: `mem_${Date.now()}_${generateRandomHex(2)}`,
        tenantId,
        userId: `usr_inv_${Date.now()}`,
        name: deriveNameFromEmail(inv.email),
        email: inv.email,
        title: 'Workspace Member',
        roleId: inv.roleId,
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: new Date().toISOString(),
        joinedAt: new Date().toISOString(),
      };
      db.members.unshift(memberRecord);
    }

    inv.status = 'accepted';
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:accept_invite',
      resource: inv.email,
      outcome: 'allowed',
      ipAddress,
      detail: 'Invitation accepted and member provisioned inside tenant partition',
    });

    return memberRecord;
  }

  updateMemberRole(tenantId, actor, memberId, nextRoleId, ipAddress) {
    assertTenantScope('members', tenantId);
    const member = this.queryCollection('members', tenantId, (m) => m.id === memberId)[0];
    if (!member) throw new HttpError(404, 'Member not found in active tenant');

    const targetRole = this.queryCollection('roles', tenantId, (r) => r.id === nextRoleId)[0];
    if (!targetRole) throw new HttpError(400, 'Target role does not belong to active tenant');

    const currentRole = this.queryCollection('roles', tenantId, (r) => r.id === member.roleId)[0];
    if (currentRole?.name === 'Admin' && targetRole.name !== 'Admin') {
      const adminCount = this.queryCollection(
        'members',
        tenantId,
        (m) => m.status === 'active' && m.roleId === currentRole.id
      ).length;
      if (adminCount <= 1) {
        throw new HttpError(409, 'Cannot demote the last active Admin in this tenant');
      }
    }

    member.roleId = nextRoleId;
    member.tokenVersion += 1;
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:update_role',
      resource: member.email,
      outcome: 'allowed',
      ipAddress,
      detail: `Reassigned role to ${targetRole.name}; incremented tokenVersion to v${member.tokenVersion}`,
    });

    return member;
  }

  updateMemberProfile(tenantId, actor, memberId, updates, ipAddress) {
    assertTenantScope('members', tenantId);
    const db = this.ensureLoaded();
    const member = this.queryCollection('members', tenantId, (m) => m.id === memberId)[0];
    if (!member) throw new HttpError(404, 'Member not found in active tenant');

    const trimmedName = String(updates.name || '').trim();
    const trimmedEmail = String(updates.email || '').trim().toLowerCase();
    if (!trimmedName) throw new HttpError(400, 'Member name is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new HttpError(400, 'Please enter a valid email address');
    }

    const duplicate = this.queryCollection(
      'members',
      tenantId,
      (m) => m.id !== member.id && m.email.toLowerCase() === trimmedEmail
    )[0];
    if (duplicate) {
      throw new HttpError(409, 'Another user already uses this email address');
    }

    if (updates.roleId && updates.roleId !== member.roleId) {
      const targetRole = this.queryCollection('roles', tenantId, (r) => r.id === updates.roleId)[0];
      if (!targetRole) throw new HttpError(400, 'Target role does not belong to active tenant');

      const currentRole = this.queryCollection('roles', tenantId, (r) => r.id === member.roleId)[0];
      if (currentRole?.name === 'Admin' && targetRole.name !== 'Admin') {
        const adminCount = this.queryCollection(
          'members',
          tenantId,
          (m) => m.status === 'active' && m.roleId === currentRole.id
        ).length;
        if (adminCount <= 1) {
          throw new HttpError(409, 'Cannot demote the last active Admin in this tenant');
        }
      }
      member.roleId = updates.roleId;
      member.tokenVersion += 1;
    }

    const previousEmail = member.email;
    member.name = trimmedName;
    member.email = trimmedEmail;
    if (updates.title !== undefined && String(updates.title).trim()) {
      member.title = String(updates.title).trim();
    }

    if (member.status === 'pending') {
      for (const inv of db.invitations) {
        if (
          inv.tenantId === tenantId &&
          inv.status === 'pending' &&
          inv.email.toLowerCase() === previousEmail.toLowerCase()
        ) {
          inv.email = trimmedEmail;
        }
      }
    }

    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:update',
      resource: member.email,
      outcome: 'allowed',
      ipAddress,
      detail: `Updated member profile (${member.name} · ${member.email})`,
    });

    return member;
  }

  toggleMemberStatus(tenantId, actor, memberId, ipAddress) {
    assertTenantScope('members', tenantId);
    const member = this.queryCollection('members', tenantId, (m) => m.id === memberId)[0];
    if (!member) throw new HttpError(404, 'Member not found');
    if (member.userId === actor.userId) {
      throw new HttpError(400, 'Cannot suspend your own active session');
    }

    member.status = member.status === 'active' ? 'suspended' : 'active';
    member.tokenVersion += 1;
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:suspend',
      resource: member.email,
      outcome: 'allowed',
      ipAddress,
      detail: `Set member status to ${member.status}`,
    });

    return member;
  }

  removeMember(tenantId, actor, memberId, ipAddress) {
    assertTenantScope('members', tenantId);
    const db = this.ensureLoaded();
    const target = this.queryCollection('members', tenantId, (m) => m.id === memberId)[0];
    if (!target) throw new HttpError(404, 'Member not found');
    if (target.userId === actor.userId) {
      throw new HttpError(400, 'Cannot remove your own active admin account');
    }

    const targetRole = this.queryCollection('roles', tenantId, (r) => r.id === target.roleId)[0];
    if (targetRole?.name === 'Admin' && target.status === 'active') {
      const adminCount = this.queryCollection(
        'members',
        tenantId,
        (m) => m.status === 'active' && m.roleId === targetRole.id
      ).length;
      if (adminCount <= 1) {
        throw new HttpError(409, 'Cannot remove the last active Admin in this tenant');
      }
    }

    db.members = db.members.filter((m) => !(m.id === memberId && m.tenantId === tenantId));
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'users:remove',
      resource: target.email,
      outcome: 'allowed',
      ipAddress,
      detail: 'Removed member from tenant workspace',
    });
  }

  createRole(tenantId, actor, { name, description, permissions }, ipAddress) {
    assertTenantScope('roles', tenantId);
    const db = this.ensureLoaded();
    const trimmed = String(name || '').trim();
    if (!trimmed) throw new HttpError(400, 'Role name is required');

    const exists = this.queryCollection(
      'roles',
      tenantId,
      (r) => r.name.toLowerCase() === trimmed.toLowerCase()
    )[0];
    if (exists) throw new HttpError(409, `Role "${trimmed}" already exists in this tenant`);

    const validPerms = Array.from(
      new Set((permissions || []).filter((p) => ALL_PERMISSIONS.includes(p)))
    );

    const newRole = {
      id: `rol_${Date.now()}_${generateRandomHex(2)}`,
      tenantId,
      name: trimmed,
      description: String(description || '').trim() || 'Custom tenant-scoped RBAC role',
      isSystem: false,
      permissions: validPerms,
    };

    db.roles.push(newRole);
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'roles:create',
      resource: `Role(${trimmed})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Created custom role with ${newRole.permissions.length} permissions`,
    });

    return newRole;
  }

  updateRolePermissions(tenantId, actor, roleId, permissions, ipAddress) {
    assertTenantScope('roles', tenantId);
    const target = this.queryCollection('roles', tenantId, (r) => r.id === roleId)[0];
    if (!target) throw new HttpError(404, 'Role not found in this tenant');
    if (target.isSystem && target.name === 'Admin') {
      throw new HttpError(403, 'System Admin role permissions are locked against lockout');
    }

    target.permissions = Array.from(
      new Set((permissions || []).filter((p) => ALL_PERMISSIONS.includes(p)))
    );
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'roles:update',
      resource: `Role(${target.name})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Updated permission matrix (${target.permissions.length} permissions enabled)`,
    });

    return target;
  }

  updateRoleDetails(tenantId, actor, roleId, updates, ipAddress) {
    assertTenantScope('roles', tenantId);
    const target = this.queryCollection('roles', tenantId, (r) => r.id === roleId)[0];
    if (!target) throw new HttpError(404, 'Role not found in this tenant');

    const trimmedName = String(updates.name || '').trim();
    const trimmedDesc = String(updates.description || '').trim();
    if (!trimmedName) throw new HttpError(400, 'Role name cannot be empty');
    if (!trimmedDesc) throw new HttpError(400, 'Role description cannot be empty');

    if (target.isSystem) {
      if (trimmedName.toLowerCase() !== target.name.toLowerCase()) {
        throw new HttpError(400, `System role "${target.name}" name cannot be changed`);
      }
    } else if (trimmedName.toLowerCase() !== target.name.toLowerCase()) {
      const duplicate = this.queryCollection(
        'roles',
        tenantId,
        (r) => r.id !== target.id && r.name.toLowerCase() === trimmedName.toLowerCase()
      )[0];
      if (duplicate) throw new HttpError(409, `Role "${trimmedName}" already exists in this tenant`);
      target.name = trimmedName;
    }

    target.description = trimmedDesc;
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'roles:update_details',
      resource: `Role(${target.name})`,
      outcome: 'allowed',
      ipAddress,
      detail: 'Updated role metadata',
    });

    return target;
  }

  deleteRole(tenantId, actor, roleId, ipAddress) {
    assertTenantScope('roles', tenantId);
    const db = this.ensureLoaded();
    const target = this.queryCollection('roles', tenantId, (r) => r.id === roleId)[0];
    if (!target) throw new HttpError(404, 'Role not found');
    if (target.isSystem) throw new HttpError(400, 'Cannot delete system baseline roles');

    const assigned = this.queryCollection('members', tenantId, (m) => m.roleId === roleId)[0];
    if (assigned) {
      throw new HttpError(409, 'Reassign members before deleting this custom role');
    }

    db.roles = db.roles.filter((r) => !(r.id === roleId && r.tenantId === tenantId));
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'roles:delete',
      resource: `Role(${target.name})`,
      outcome: 'allowed',
      ipAddress,
      detail: 'Deleted unused custom role',
    });
  }

  createApiKey(tenantId, actor, { name, scopes }, ipAddress) {
    assertTenantScope('apiKeys', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new HttpError(404, 'Tenant not found');

    const trimmedName = String(name || '').trim();
    if (!trimmedName) throw new HttpError(400, 'API key name is required');

    const validScopes = Array.from(
      new Set((scopes || []).filter((s) => ALL_PERMISSIONS.includes(s)))
    );
    if (validScopes.length === 0) {
      throw new HttpError(400, 'Select at least one permission scope');
    }

    const hex = generateRandomHex(18);
    const slugCode = tenant.slug.slice(0, 2);
    const prefix = `tos_live_${slugCode}_${hex.slice(0, 4)}`;
    const rawKey = `${prefix}_${hex.slice(4)}`;

    const record = {
      id: `key_${Date.now()}_${generateRandomHex(2)}`,
      tenantId,
      name: trimmedName,
      prefix,
      keyHash: sha256(rawKey),
      scopes: validScopes,
      createdByEmail: actor.email,
      lastUsedAt: null,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };

    db.apiKeys.unshift(record);
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'api_keys:create',
      resource: `ApiKey(${prefix})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Issued SHA-256 hashed API key with ${validScopes.length} scope(s)`,
    });

    const { keyHash: _hidden, ...safeRecord } = record;
    return { record: safeRecord, rawKey };
  }

  revokeApiKey(tenantId, actor, keyId, ipAddress) {
    assertTenantScope('apiKeys', tenantId);
    const key = this.queryCollection('apiKeys', tenantId, (k) => k.id === keyId)[0];
    if (!key) throw new HttpError(404, 'API key not found in this tenant');

    key.revokedAt = new Date().toISOString();
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'api_keys:revoke',
      resource: `ApiKey(${key.prefix})`,
      outcome: 'allowed',
      ipAddress,
      detail: 'Revoked tenant API key',
    });
  }

  verifyApiKey(tenantId, actor, rawKey, requiredScope, ipAddress) {
    assertTenantScope('apiKeys', tenantId);
    const db = this.ensureLoaded();
    const trimmed = String(rawKey || '').trim();
    if (!trimmed) {
      return { valid: false, status: 401, reason: 'HTTP 401 Unauthorized — Missing API key' };
    }

    const hash = sha256(trimmed);
    const key = this.queryCollection('apiKeys', tenantId, (k) => k.keyHash === hash)[0];
    if (!key) {
      const foreignKey = this.queryCollection(
        'apiKeys',
        null,
        (k) => k.keyHash === hash,
        { bypassTenantIsolation: true }
      )[0];
      const reason = foreignKey
        ? `HTTP 403 Forbidden — API key belongs to foreign tenant "${foreignKey.tenantId}", rejected by tenantId partition.`
        : 'HTTP 401 Unauthorized — SHA-256 digest did not match any key in this tenant.';
      this.appendAudit(tenantId, {
        actorEmail: actor.email,
        actorRole: actor.roleName,
        action: 'api_keys:verify',
        resource: 'ApiKey(unknown)',
        outcome: 'denied',
        ipAddress,
        detail: reason,
      });
      return { valid: false, status: foreignKey ? 403 : 401, reason };
    }

    if (key.revokedAt) {
      const reason = `HTTP 401 Unauthorized — Key "${key.prefix}" was revoked on ${new Date(
        key.revokedAt
      ).toLocaleDateString()}.`;
      this.appendAudit(tenantId, {
        actorEmail: actor.email,
        actorRole: actor.roleName,
        action: 'api_keys:verify',
        resource: `ApiKey(${key.prefix})`,
        outcome: 'denied',
        ipAddress,
        detail: reason,
      });
      return { valid: false, status: 401, reason, keyName: key.name, prefix: key.prefix };
    }

    if (requiredScope && !key.scopes.includes(requiredScope)) {
      const reason = `HTTP 403 Forbidden — Key "${key.prefix}" lacks required scope "${requiredScope}".`;
      this.appendAudit(tenantId, {
        actorEmail: actor.email,
        actorRole: actor.roleName,
        action: 'api_keys:verify',
        resource: `ApiKey(${key.prefix})`,
        outcome: 'denied',
        ipAddress,
        detail: reason,
      });
      return {
        valid: false,
        status: 403,
        reason,
        keyName: key.name,
        prefix: key.prefix,
        scopes: key.scopes,
      };
    }

    key.lastUsedAt = new Date().toISOString();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (tenant) {
      tenant.apiCallsUsed = Math.min(tenant.apiQuotaMonthly, tenant.apiCallsUsed + 1);
    }
    this.persist();

    const reason = `HTTP 200 OK — Verified SHA-256 digest for "${key.name}" (${key.prefix}) with scope "${requiredScope || 'any'}".`;
    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'api_keys:verify',
      resource: `ApiKey(${key.prefix})`,
      outcome: 'allowed',
      ipAddress,
      detail: reason,
    });

    return {
      valid: true,
      status: 200,
      reason,
      keyName: key.name,
      prefix: key.prefix,
      scopes: key.scopes,
      apiCallsUsed: tenant?.apiCallsUsed,
    };
  }

  changePlan(tenantId, actor, plan, ipAddress) {
    assertTenantScope('tenants', tenantId);
    const db = this.ensureLoaded();
    const tenant = db.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new HttpError(404, 'Tenant not found');

    const spec = PLAN_SPECS[plan];
    if (!spec) throw new HttpError(400, 'Invalid subscription plan tier');

    tenant.plan = plan;
    tenant.seatsLimit = spec.seats;
    tenant.apiQuotaMonthly = spec.quota;
    tenant.monthlySpendUsd = spec.spend;
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'billing:manage',
      resource: `Plan(${plan})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Updated tenant subscription to ${plan.toUpperCase()}`,
    });

    return tenant;
  }

  payInvoice(tenantId, actor, invoiceId, ipAddress) {
    assertTenantScope('invoices', tenantId);
    const invoice = this.queryCollection('invoices', tenantId, (inv) => inv.id === invoiceId)[0];
    if (!invoice) throw new HttpError(404, 'Invoice not found in this tenant');
    if (invoice.status === 'paid') return invoice;

    invoice.status = 'paid';
    this.persist();

    this.appendAudit(tenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'billing:pay_invoice',
      resource: `Invoice(${invoice.id})`,
      outcome: 'allowed',
      ipAddress,
      detail: `Settled invoice ${invoice.id} ($${invoice.amountUsd})`,
    });

    return invoice;
  }

  runIsolationProbe(activeTenantId, actor, targetTenantId, ipAddress) {
    assertTenantScope('auditLogs', activeTenantId);
    if (targetTenantId !== activeTenantId) {
      const reason = `HTTP 403 Forbidden — X-Tenant-ID "${targetTenantId}" does not match signed JWT claim tenantId "${activeTenantId}". Tenant isolation guard rejected cross-tenant read.`;
      this.appendAudit(activeTenantId, {
        actorEmail: actor.email,
        actorRole: actor.roleName,
        action: 'security:idor_probe',
        resource: `Tenant(${targetTenantId})`,
        outcome: 'denied',
        ipAddress,
        detail: reason,
      });
      return { blocked: true, reason };
    }

    const reason = `HTTP 200 OK — Query scoped to active JWT tenantId "${activeTenantId}".`;
    this.appendAudit(activeTenantId, {
      actorEmail: actor.email,
      actorRole: actor.roleName,
      action: 'security:idor_probe',
      resource: `Tenant(${targetTenantId})`,
      outcome: 'allowed',
      ipAddress,
      detail: reason,
    });
    return { blocked: false, reason };
  }

  exportAuditLogs(tenantId) {
    assertTenantScope('auditLogs', tenantId);
    return this.queryCollection('auditLogs', tenantId);
  }
}

export const tenantStore = new TenantStore();
