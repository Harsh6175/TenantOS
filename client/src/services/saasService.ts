import { ALL_PERMISSIONS } from '@/lib/permissions';
import { apiRequest, isLiveBackendEnabled } from '@/lib/apiClient';
import {
  createInitialMockStore,
  loadMockStore,
  resetMockStore,
  saveMockStore,
} from '@/services/mockDatabase';
import {
  AcceptInviteInput,
  AccountProfileUpdate,
  ApiKeyRecord,
  ApiKeyVerifyResult,
  AuditLogEntry,
  AuthSession,
  Invitation,
  InviteVerification,
  InvoiceRecord,
  JwtClaims,
  Permission,
  PlanTier,
  PortalBrandingInfo,
  Role,
  Tenant,
  TenantBranding,
  TenantMember,
  TenantSnapshot,
  WorkspaceMembershipSummary,
  WorkspaceSignupInput,
} from '@/types/saas';

function base64UrlEncode(obj: object): string {
  const json = JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function buildMockJwt(claims: JwtClaims): string {
  const header = base64UrlEncode({ alg: 'HS256', typ: 'JWT' });
  const payload = base64UrlEncode(claims);
  const sig = base64UrlEncode({ sig: `tenantos_${claims.tenantId}_v${claims.tokenVersion}` });
  return `${header}.${payload}.${sig}`;
}

function createSessionForUser(
  userId: string,
  preferredTenantId?: string
): AuthSession {
  const store = loadMockStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) throw new Error('Account not found');

  const userMemberships = store.members.filter(
    (m) => m.userId === user.id && m.status === 'active'
  );
  if (userMemberships.length === 0) {
    throw new Error('No active workspace memberships found for this account');
  }

  const workspaces: WorkspaceMembershipSummary[] = userMemberships
    .map((m) => {
      const tenant = store.tenants.find((t) => t.id === m.tenantId);
      const role = store.roles.find((r) => r.id === m.roleId);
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
    .filter((w): w is WorkspaceMembershipSummary => w !== null);

  const activeMembership =
    (preferredTenantId
      ? userMemberships.find((m) => m.tenantId === preferredTenantId)
      : undefined) || userMemberships[0];

  const activeTenant = store.tenants.find((t) => t.id === activeMembership.tenantId)!;
  const activeRole = store.roles.find((r) => r.id === activeMembership.roleId)!;

  const now = Math.floor(Date.now() / 1000);
  const claims: JwtClaims = {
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

  return {
    accessToken: buildMockJwt(claims),
    claims,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      title: user.title,
      mfaEnabled: user.mfaEnabled,
    },
    workspaces,
  };
}

function appendAudit(
  tenantId: string,
  actorEmail: string,
  actorRole: string,
  action: string,
  resource: string,
  outcome: 'allowed' | 'denied',
  detail: string
) {
  const store = loadMockStore();
  const entry: AuditLogEntry = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tenantId,
    actorEmail,
    actorRole,
    action,
    resource,
    outcome,
    ipAddress: '104.28.14.92',
    detail,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(entry);
  saveMockStore(store);
  return entry;
}

function assertTenantPermission(
  session: AuthSession,
  required: Permission,
  action: string,
  resource: string
) {
  const store = loadMockStore();
  const membership = store.members.find(
    (m) =>
      m.tenantId === session.claims.tenantId &&
      m.userId === session.user.id &&
      m.status === 'active'
  );
  if (!membership) {
    throw new Error('Tenant isolation violation: membership not found');
  }
  const role = store.roles.find(
    (r) => r.id === membership.roleId && r.tenantId === session.claims.tenantId
  );
  if (!role || !role.permissions.includes(required)) {
    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role?.name || session.claims.roleName,
      action,
      resource,
      'denied',
      `Blocked by RBAC guard: missing ${required}`
    );
    throw new Error(`Permission denied: requires ${required}`);
  }
  return { store, role, membership };
}

export const saasService = {
  async login(
    email: string,
    password: string,
    workspaceSlug?: string
  ): Promise<AuthSession> {
    if (isLiveBackendEnabled()) {
      return apiRequest<AuthSession>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, workspaceSlug }),
      });
    }

    const store = loadMockStore();
    const user = store.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!user || user.password !== password) {
      throw new Error('Invalid email or password');
    }

    let preferredTenantId: string | undefined;
    if (workspaceSlug?.trim()) {
      const tenant = store.tenants.find(
        (t) => t.slug.toLowerCase() === workspaceSlug.trim().toLowerCase()
      );
      if (!tenant) {
        throw new Error(`Workspace "${workspaceSlug}" does not exist`);
      }
      const member = store.members.find(
        (m) => m.tenantId === tenant.id && m.userId === user.id
      );
      if (!member) {
        throw new Error(`User is not a member of "${tenant.name}"`);
      }
      preferredTenantId = tenant.id;
    }

    const session = createSessionForUser(user.id, preferredTenantId);
    appendAudit(
      session.claims.tenantId,
      session.user.email,
      session.claims.roleName,
      'auth:login',
      `Tenant(${session.claims.tenantSlug})`,
      'allowed',
      `Issued tenant-scoped JWT v${session.claims.tokenVersion}`
    );
    return session;
  },

  async switchTenant(session: AuthSession, targetTenantId: string): Promise<AuthSession> {
    if (isLiveBackendEnabled()) {
      return apiRequest<AuthSession>('/auth/switch-tenant', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ tenantId: targetTenantId }),
      });
    }

    const nextSession = createSessionForUser(session.user.id, targetTenantId);
    appendAudit(
      nextSession.claims.tenantId,
      nextSession.user.email,
      nextSession.claims.roleName,
      'auth:switch_tenant',
      `Tenant(${nextSession.claims.tenantSlug})`,
      'allowed',
      `Switched active tenant context via verified Membership`
    );
    return nextSession;
  },

  async getTenantSnapshot(session: AuthSession): Promise<TenantSnapshot> {
    if (isLiveBackendEnabled()) {
      return apiRequest<TenantSnapshot>('/tenant/snapshot', {
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
    }

    const store = loadMockStore();
    const tid = session.claims.tenantId;
    const tenant = store.tenants.find((t) => t.id === tid);
    if (!tenant) throw new Error('Tenant not found');

    // Strictly filter EVERY collection by verified tenantId
    return {
      tenant,
      roles: store.roles.filter((r) => r.tenantId === tid),
      members: store.members.filter((m) => m.tenantId === tid),
      invitations: store.invitations.filter((i) => i.tenantId === tid),
      apiKeys: store.apiKeys.filter((k) => k.tenantId === tid),
      invoices: store.invoices.filter((inv) => inv.tenantId === tid),
      auditLogs: store.auditLogs.filter((a) => a.tenantId === tid),
    };
  },

  async updateBranding(
    session: AuthSession,
    branding: TenantBranding
  ): Promise<TenantBranding> {
    if (isLiveBackendEnabled()) {
      return apiRequest<TenantBranding>('/tenant/branding', {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify(branding),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'branding:write',
      'branding:write',
      `TenantBranding(${session.claims.tenantSlug})`
    );
    const tenant = store.tenants.find((t) => t.id === session.claims.tenantId)!;
    tenant.branding = { ...branding };
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'branding:write',
      `TenantBranding(${tenant.slug})`,
      'allowed',
      `Updated brand colors (${branding.primaryColor} / ${branding.accentColor}) & domain`
    );
    return tenant.branding;
  },

  async inviteUser(
    session: AuthSession,
    email: string,
    roleId: string,
    fullName?: string
  ): Promise<{ invitation: Invitation; rawToken: string }> {
    if (isLiveBackendEnabled()) {
      return apiRequest<{ invitation: Invitation; rawToken: string }>('/users/invite', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ email, roleId, name: fullName }),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:invite',
      'users:invite',
      email
    );

    const targetRole = store.roles.find(
      (r) => r.id === roleId && r.tenantId === session.claims.tenantId
    );
    if (!targetRole) throw new Error('Invalid role for active tenant');

    const normalized = email.trim().toLowerCase();
    const alreadyMember = store.members.some(
      (m) => m.tenantId === session.claims.tenantId && m.email.toLowerCase() === normalized
    );
    if (alreadyMember) {
      throw new Error('User is already an active, pending, or suspended member of this tenant');
    }

    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const rawToken = `tos_inv_${randomHex}`;
    const nowIso = new Date().toISOString();
    const invitation: Invitation = {
      id: `inv_${Date.now()}`,
      tenantId: session.claims.tenantId,
      email: normalized,
      roleId,
      invitedByEmail: session.user.email,
      tokenPreview: `${rawToken.slice(0, 12)}...${rawToken.slice(-4)}`,
      status: 'pending',
      expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
      createdAt: nowIso,
    };

    const localPart = normalized.split('@')[0] || 'member';
    const derivedName = localPart
      .split(/[._-]+/)
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' ');

    const pendingMember: TenantMember = {
      id: `mem_inv_${Date.now()}`,
      tenantId: session.claims.tenantId,
      userId: `usr_pending_${Date.now()}`,
      name: fullName?.trim() || derivedName || normalized,
      email: normalized,
      title: 'Invited Member',
      roleId,
      status: 'pending',
      tokenVersion: 1,
      lastActiveAt: nowIso,
      joinedAt: nowIso,
    };

    store.invitations.unshift(invitation);
    store.members.unshift(pendingMember);
    store.inviteTokenMap = { ...(store.inviteTokenMap || {}), [rawToken]: invitation.id };
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'users:invite',
      normalized,
      'allowed',
      `Created 7-day expiring invitation as ${targetRole.name}`
    );

    return { invitation, rawToken };
  },

  async revokeInvitation(session: AuthSession, invitationId: string): Promise<void> {
    if (isLiveBackendEnabled()) {
      await apiRequest(`/users/invitations/${invitationId}`, {
        method: 'DELETE',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
      return;
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:invite',
      'users:revoke_invite',
      invitationId
    );
    const inv = store.invitations.find(
      (i) => i.id === invitationId && i.tenantId === session.claims.tenantId
    );
    if (!inv) throw new Error('Invitation not found in this tenant');
    inv.status = 'revoked';
    store.members = store.members.filter(
      (m) =>
        !(
          m.tenantId === session.claims.tenantId &&
          m.email.toLowerCase() === inv.email.toLowerCase() &&
          m.status === 'pending'
        )
    );
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'users:revoke_invite',
      inv.email,
      'allowed',
      'Revoked pending workspace invitation'
    );
  },

  async updateMemberRole(
    session: AuthSession,
    memberId: string,
    nextRoleId: string
  ): Promise<TenantMember> {
    if (isLiveBackendEnabled()) {
      return apiRequest<TenantMember>(`/users/${memberId}/role`, {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ roleId: nextRoleId }),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:update_role',
      'users:update_role',
      memberId
    );

    const member = store.members.find(
      (m) => m.id === memberId && m.tenantId === session.claims.tenantId
    );
    if (!member) throw new Error('Member not found in active tenant');

    const targetRole = store.roles.find(
      (r) => r.id === nextRoleId && r.tenantId === session.claims.tenantId
    );
    if (!targetRole) throw new Error('Target role does not belong to active tenant');

    // Protect last active Admin
    const currentRole = store.roles.find((r) => r.id === member.roleId);
    if (currentRole?.name === 'Admin' && targetRole.name !== 'Admin') {
      const adminCount = store.members.filter(
        (m) =>
          m.tenantId === session.claims.tenantId &&
          m.status === 'active' &&
          m.roleId === currentRole.id
      ).length;
      if (adminCount <= 1) {
        throw new Error('Cannot demote the last active Admin in this tenant');
      }
    }

    member.roleId = nextRoleId;
    member.tokenVersion += 1; // Immediately invalidate stale JWTs
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'users:update_role',
      member.email,
      'allowed',
      `Reassigned role to ${targetRole.name}; incremented tokenVersion to v${member.tokenVersion}`
    );
    return member;
  },

  async toggleMemberStatus(session: AuthSession, memberId: string): Promise<TenantMember> {
    if (isLiveBackendEnabled()) {
      return apiRequest<TenantMember>(`/users/${memberId}/status`, {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:suspend',
      'users:suspend',
      memberId
    );

    const member = store.members.find(
      (m) => m.id === memberId && m.tenantId === session.claims.tenantId
    );
    if (!member) throw new Error('Member not found');
    if (member.userId === session.user.id) {
      throw new Error('Cannot suspend your own active session');
    }

    member.status = member.status === 'active' ? 'suspended' : 'active';
    member.tokenVersion += 1;
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'users:suspend',
      member.email,
      'allowed',
      `Set member status to ${member.status}`
    );
    return member;
  },

  async removeMember(session: AuthSession, memberId: string): Promise<void> {
    if (isLiveBackendEnabled()) {
      await apiRequest(`/users/${memberId}`, {
        method: 'DELETE',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
      return;
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:remove',
      'users:remove',
      memberId
    );
    const idx = store.members.findIndex(
      (m) => m.id === memberId && m.tenantId === session.claims.tenantId
    );
    if (idx === -1) throw new Error('Member not found');
    const target = store.members[idx];
    if (target.userId === session.user.id) {
      throw new Error('Cannot remove your own active admin account');
    }

    store.members.splice(idx, 1);
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'users:remove',
      target.email,
      'allowed',
      'Removed member from tenant workspace'
    );
  },

  async updateMemberProfile(
    session: AuthSession,
    memberId: string,
    updates: { name: string; email: string; roleId: string; title?: string }
  ): Promise<TenantMember> {
    if (isLiveBackendEnabled()) {
      return apiRequest<TenantMember>(`/users/${memberId}`, {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify(updates),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:update_role',
      'users:update',
      memberId
    );
    const member = store.members.find(
      (m) => m.id === memberId && m.tenantId === session.claims.tenantId
    );
    if (!member) throw new Error('Member not found in active tenant');

    const trimmedName = updates.name.trim();
    const trimmedEmail = updates.email.trim().toLowerCase();
    if (!trimmedName) throw new Error('Member name is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new Error('Please enter a valid email address');
    }
    if (
      store.members.some(
        (m) =>
          m.id !== member.id &&
          m.tenantId === session.claims.tenantId &&
          m.email.toLowerCase() === trimmedEmail
      )
    ) {
      throw new Error('Another user already uses this email address');
    }

    if (updates.roleId !== member.roleId) {
      const targetRole = store.roles.find(
        (r) => r.id === updates.roleId && r.tenantId === session.claims.tenantId
      );
      if (!targetRole) throw new Error('Target role does not belong to active tenant');

      const currentRole = store.roles.find((r) => r.id === member.roleId);
      if (currentRole?.name === 'Admin' && targetRole.name !== 'Admin') {
        const adminCount = store.members.filter(
          (m) =>
            m.tenantId === session.claims.tenantId &&
            m.status === 'active' &&
            m.roleId === currentRole.id
        ).length;
        if (adminCount <= 1) {
          throw new Error('Cannot demote the last active Admin in this tenant');
        }
      }
      member.roleId = updates.roleId;
      member.tokenVersion += 1;
    }

    const previousEmail = member.email;
    member.name = trimmedName;
    member.email = trimmedEmail;
    if (updates.title !== undefined && updates.title.trim()) {
      member.title = updates.title.trim();
    }
    if (member.status === 'pending') {
      store.invitations.forEach((inv) => {
        if (
          inv.tenantId === session.claims.tenantId &&
          inv.status === 'pending' &&
          inv.email.toLowerCase() === previousEmail.toLowerCase()
        ) {
          inv.email = trimmedEmail;
        }
      });
    }
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'users:update',
      member.email,
      'allowed',
      `Updated member profile (${member.name} · ${member.email})`
    );
    return member;
  },

  async acceptInvitation(session: AuthSession, invitationId: string): Promise<TenantMember> {
    if (isLiveBackendEnabled()) {
      return apiRequest<TenantMember>(`/users/invitations/${invitationId}/accept`, {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'users:invite',
      'users:accept_invite',
      invitationId
    );
    const tenant = store.tenants.find((t) => t.id === session.claims.tenantId)!;
    const inv = store.invitations.find(
      (i) => i.id === invitationId && i.tenantId === session.claims.tenantId
    );
    if (!inv || inv.status !== 'pending') {
      throw new Error('Pending invitation not found');
    }

    const existingPending = store.members.find(
      (m) =>
        m.tenantId === tenant.id &&
        m.email.toLowerCase() === inv.email.toLowerCase() &&
        m.status === 'pending'
    );

    let memberRecord: TenantMember;
    if (existingPending) {
      existingPending.status = 'active';
      existingPending.title = 'Workspace Member';
      existingPending.lastActiveAt = new Date().toISOString();
      memberRecord = existingPending;
    } else {
      const activeCount = store.members.filter((m) => m.tenantId === tenant.id).length;
      if (activeCount >= tenant.seatsLimit) {
        throw new Error(
          `Seat limit (${tenant.seatsLimit}) reached. Upgrade plan to add more members.`
        );
      }

      const localPart = inv.email.split('@')[0] || 'member';
      const derivedName = localPart
        .split(/[._-]+/)
        .filter(Boolean)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(' ');

      memberRecord = {
        id: `mem_${Date.now()}`,
        tenantId: tenant.id,
        userId: `usr_inv_${Date.now()}`,
        name: derivedName || inv.email,
        email: inv.email,
        title: 'Workspace Member',
        roleId: inv.roleId,
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: new Date().toISOString(),
        joinedAt: new Date().toISOString(),
      };
      store.members.unshift(memberRecord);
    }

    inv.status = 'accepted';
    saveMockStore(store);

    appendAudit(
      tenant.id,
      session.user.email,
      role.name,
      'users:accept_invite',
      inv.email,
      'allowed',
      'Invitation accepted and member provisioned inside tenant partition'
    );
    return memberRecord;
  },

  async createRole(
    session: AuthSession,
    name: string,
    description: string,
    permissions: Permission[]
  ): Promise<Role> {
    if (isLiveBackendEnabled()) {
      return apiRequest<Role>('/roles', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ name, description, permissions }),
      });
    }

    const { store, role: actorRole } = assertTenantPermission(
      session,
      'roles:create',
      'roles:create',
      name
    );

    const trimmed = name.trim();
    if (!trimmed) throw new Error('Role name is required');
    const exists = store.roles.some(
      (r) =>
        r.tenantId === session.claims.tenantId &&
        r.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) throw new Error(`Role "${trimmed}" already exists in this tenant`);

    const newRole: Role = {
      id: `rol_${Date.now()}`,
      tenantId: session.claims.tenantId,
      name: trimmed,
      description: description.trim() || 'Custom tenant-scoped RBAC role',
      isSystem: false,
      permissions: Array.from(new Set(permissions)),
    };

    store.roles.push(newRole);
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      actorRole.name,
      'roles:create',
      `Role(${trimmed})`,
      'allowed',
      `Created custom role with ${newRole.permissions.length} permissions`
    );
    return newRole;
  },

  async updateRolePermissions(
    session: AuthSession,
    roleId: string,
    permissions: Permission[]
  ): Promise<Role> {
    if (isLiveBackendEnabled()) {
      return apiRequest<Role>(`/roles/${roleId}`, {
        method: 'PUT',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ permissions }),
      });
    }

    const { store, role: actorRole } = assertTenantPermission(
      session,
      'roles:update',
      'roles:update',
      roleId
    );
    const target = store.roles.find(
      (r) => r.id === roleId && r.tenantId === session.claims.tenantId
    );
    if (!target) throw new Error('Role not found in this tenant');
    if (target.isSystem && target.name === 'Admin') {
      throw new Error('System Admin role permissions are locked against lockout');
    }

    target.permissions = Array.from(new Set(permissions));
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      actorRole.name,
      'roles:update',
      `Role(${target.name})`,
      'allowed',
      `Updated permission matrix (${target.permissions.length} permissions enabled)`
    );
    return target;
  },

  async updateRoleDetails(
    session: AuthSession,
    roleId: string,
    updates: { name: string; description: string }
  ): Promise<Role> {
    if (isLiveBackendEnabled()) {
      return apiRequest<Role>(`/roles/${roleId}/details`, {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify(updates),
      });
    }

    const { store, role: actorRole } = assertTenantPermission(
      session,
      'roles:update',
      'roles:update_details',
      roleId
    );
    const target = store.roles.find(
      (r) => r.id === roleId && r.tenantId === session.claims.tenantId
    );
    if (!target) throw new Error('Role not found in this tenant');

    const trimmedName = updates.name.trim();
    const trimmedDesc = updates.description.trim();
    if (!trimmedName) throw new Error('Role name cannot be empty');
    if (!trimmedDesc) throw new Error('Role description cannot be empty');

    if (target.isSystem) {
      if (trimmedName.toLowerCase() !== target.name.toLowerCase()) {
        throw new Error(`System role "${target.name}" name cannot be changed`);
      }
    } else if (trimmedName.toLowerCase() !== target.name.toLowerCase()) {
      const duplicate = store.roles.some(
        (r) =>
          r.tenantId === session.claims.tenantId &&
          r.id !== target.id &&
          r.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (duplicate) throw new Error(`Role "${trimmedName}" already exists in this tenant`);
      target.name = trimmedName;
    }

    target.description = trimmedDesc;
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      actorRole.name,
      'roles:update_details',
      `Role(${target.name})`,
      'allowed',
      'Updated role metadata'
    );
    return target;
  },

  async deleteRole(session: AuthSession, roleId: string): Promise<void> {
    if (isLiveBackendEnabled()) {
      await apiRequest(`/roles/${roleId}`, {
        method: 'DELETE',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
      return;
    }

    const { store, role: actorRole } = assertTenantPermission(
      session,
      'roles:delete',
      'roles:delete',
      roleId
    );
    const idx = store.roles.findIndex(
      (r) => r.id === roleId && r.tenantId === session.claims.tenantId
    );
    if (idx === -1) throw new Error('Role not found');
    const target = store.roles[idx];
    if (target.isSystem) throw new Error('Cannot delete system baseline roles');
    const assigned = store.members.some(
      (m) => m.tenantId === session.claims.tenantId && m.roleId === roleId
    );
    if (assigned) {
      throw new Error('Reassign members before deleting this custom role');
    }

    store.roles.splice(idx, 1);
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      actorRole.name,
      'roles:delete',
      `Role(${target.name})`,
      'allowed',
      'Deleted unused custom role'
    );
  },

  async createApiKey(
    session: AuthSession,
    name: string,
    scopes: Permission[]
  ): Promise<{ record: ApiKeyRecord; rawKey: string }> {
    if (isLiveBackendEnabled()) {
      return apiRequest<{ record: ApiKeyRecord; rawKey: string }>('/api-keys', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ name, scopes }),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'api_keys:create',
      'api_keys:create',
      name
    );

    const hex = Array.from(crypto.getRandomValues(new Uint8Array(18)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const slugCode = session.claims.tenantSlug.slice(0, 2);
    const prefix = `tos_live_${slugCode}_${hex.slice(0, 4)}`;
    const rawKey = `${prefix}_${hex.slice(4)}`;

    const record: ApiKeyRecord = {
      id: `key_${Date.now()}`,
      tenantId: session.claims.tenantId,
      name: name.trim(),
      prefix,
      scopes,
      createdByEmail: session.user.email,
      lastUsedAt: null,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };

    store.apiKeys.unshift(record);
    store.apiKeySecretMap = { ...(store.apiKeySecretMap || {}), [rawKey]: record.id };
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'api_keys:create',
      `ApiKey(${prefix})`,
      'allowed',
      `Issued tenant API key with ${scopes.length} scope(s)`
    );

    return { record, rawKey };
  },

  async revokeApiKey(session: AuthSession, keyId: string): Promise<void> {
    if (isLiveBackendEnabled()) {
      await apiRequest(`/api-keys/${keyId}`, {
        method: 'DELETE',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
      return;
    }

    const { store, role } = assertTenantPermission(
      session,
      'api_keys:revoke',
      'api_keys:revoke',
      keyId
    );
    const key = store.apiKeys.find(
      (k) => k.id === keyId && k.tenantId === session.claims.tenantId
    );
    if (!key) throw new Error('API key not found in this tenant');
    key.revokedAt = new Date().toISOString();
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'api_keys:revoke',
      `ApiKey(${key.prefix})`,
      'allowed',
      'Revoked tenant API key'
    );
  },

  async changePlan(session: AuthSession, plan: PlanTier): Promise<void> {
    if (isLiveBackendEnabled()) {
      await apiRequest('/billing/plan', {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ plan }),
      });
      return;
    }

    const { store, role } = assertTenantPermission(
      session,
      'billing:manage',
      'billing:manage',
      `Plan(${plan})`
    );
    const tenant = store.tenants.find((t) => t.id === session.claims.tenantId)!;
    const planSpecs: Record<PlanTier, { seats: number; quota: number; spend: number }> = {
      starter: { seats: 10, quota: 50000, spend: 99 },
      growth: { seats: 25, quota: 100000, spend: 390 },
      enterprise: { seats: 50, quota: 250000, spend: 1290 },
    };
    const spec = planSpecs[plan];
    tenant.plan = plan;
    tenant.seatsLimit = spec.seats;
    tenant.apiQuotaMonthly = spec.quota;
    tenant.monthlySpendUsd = spec.spend;
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'billing:manage',
      `Plan(${plan})`,
      'allowed',
      `Updated tenant subscription to ${plan.toUpperCase()}`
    );
  },

  async registerWorkspace(input: WorkspaceSignupInput): Promise<AuthSession> {
    if (isLiveBackendEnabled()) {
      return apiRequest<AuthSession>('/auth/register-workspace', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }

    const store = loadMockStore();
    const companyName = input.companyName.trim();
    const slug = input.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const adminName = input.adminName.trim();
    const adminEmail = input.adminEmail.trim().toLowerCase();

    if (!companyName) throw new Error('Company name is required');
    if (!slug || slug.length < 2) {
      throw new Error('Workspace slug must be at least 2 characters');
    }
    if (store.tenants.some((t) => t.slug.toLowerCase() === slug)) {
      throw new Error(`Workspace slug "${slug}" is already taken`);
    }
    if (!adminName) throw new Error('Admin full name is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      throw new Error('Please enter a valid work email address');
    }
    if (input.password.length < 8) {
      throw new Error('Password must be at least 8 characters');
    }

    let user = store.users.find((u) => u.email.toLowerCase() === adminEmail);
    if (user) {
      if (user.password !== input.password) {
        throw new Error('An account with this email already exists. Enter its password or sign in.');
      }
    } else {
      user = {
        id: `usr_${Date.now()}`,
        name: adminName,
        email: adminEmail,
        password: input.password,
        title: 'Workspace Owner',
        mfaEnabled: false,
      };
      store.users.push(user);
    }

    const planSpecs: Record<PlanTier, { seats: number; quota: number; spend: number }> = {
      starter: { seats: 10, quota: 50000, spend: 99 },
      growth: { seats: 25, quota: 100000, spend: 390 },
      enterprise: { seats: 50, quota: 250000, spend: 1290 },
    };
    const spec = planSpecs[input.plan] || planSpecs.growth;
    const tenantId = `ten_${slug.replace(/-/g, '_')}_${Date.now().toString(36).slice(-3)}`;
    const logoText =
      companyName
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'TO';

    const tenant: Tenant = {
      id: tenantId,
      name: companyName,
      slug,
      plan: input.plan,
      status: 'active',
      seatsLimit: spec.seats,
      apiQuotaMonthly: spec.quota,
      apiCallsUsed: 1240,
      monthlySpendUsd: spec.spend,
      activeDeployments: 2,
      p95LatencyMs: 38,
      uptimePct: 99.99,
      region: input.region || 'us-east-1',
      branding: {
        companyName,
        tagline: 'Isolated Multi-Tenant Workspace',
        customDomain: `portal.${slug}.example`,
        supportEmail: `support@${slug}.example`,
        logoText,
        logoUrl: '',
        primaryColor: input.primaryColor || '#0F172A',
        accentColor: input.accentColor || '#0284C7',
        surfaceTheme: 'light',
        radius: 'soft',
      },
      usageSeries: [
        { day: 'Mon', requests: 1800, errors: 2 },
        { day: 'Tue', requests: 2150, errors: 1 },
        { day: 'Wed', requests: 2400, errors: 3 },
        { day: 'Thu', requests: 2280, errors: 1 },
        { day: 'Fri', requests: 2610, errors: 2 },
        { day: 'Sat', requests: 1420, errors: 0 },
        { day: 'Sun', requests: 1390, errors: 1 },
      ],
    };
    store.tenants.push(tenant);

    const adminRoleId = `rol_${slug}_admin_${Date.now().toString(36).slice(-3)}`;
    const managerRoleId = `rol_${slug}_manager_${Date.now().toString(36).slice(-3)}`;
    const viewerRoleId = `rol_${slug}_viewer_${Date.now().toString(36).slice(-3)}`;

    store.roles.push(
      {
        id: adminRoleId,
        tenantId,
        name: 'Admin',
        description:
          'Full tenant control including RBAC, white-labeling, billing, and isolation audits.',
        isSystem: true,
        permissions: [...ALL_PERMISSIONS],
      },
      {
        id: managerRoleId,
        tenantId,
        name: 'Manager',
        description:
          'Manage team members, invitations, branding, and API keys without billing or role deletion.',
        isSystem: true,
        permissions: [
          'dashboard:view',
          'dashboard:export',
          'users:read',
          'users:invite',
          'users:update_role',
          'users:suspend',
          'roles:read',
          'branding:read',
          'branding:write',
          'billing:read',
          'api_keys:read',
          'api_keys:create',
          'audit:read',
        ],
      },
      {
        id: viewerRoleId,
        tenantId,
        name: 'Viewer',
        description: 'Read-only access to dashboards, member directory, and billing usage summaries.',
        isSystem: true,
        permissions: ['dashboard:view', 'users:read', 'roles:read', 'branding:read', 'billing:read'],
      }
    );

    const nowIso = new Date().toISOString();
    store.members.push({
      id: `mem_${Date.now()}`,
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

    store.invoices.unshift({
      id: `INV-${slug.toUpperCase().slice(0, 4)}-${new Date().getFullYear()}`,
      tenantId,
      period: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      amountUsd: spec.spend,
      status: 'paid',
      issuedAt: nowIso,
    });

    saveMockStore(store);
    appendAudit(
      tenantId,
      adminEmail,
      'Admin',
      'tenant:provision',
      `Tenant(${slug})`,
      'allowed',
      `Provisioned isolated workspace on ${input.plan.toUpperCase()} plan`
    );

    return createSessionForUser(user.id, tenantId);
  },

  async getPortalBranding(slug: string): Promise<PortalBrandingInfo> {
    if (isLiveBackendEnabled()) {
      return apiRequest<PortalBrandingInfo>(`/auth/portal/${encodeURIComponent(slug)}`);
    }

    const store = loadMockStore();
    const tenant = store.tenants.find(
      (t) => t.slug.toLowerCase() === slug.trim().toLowerCase()
    );
    if (!tenant) throw new Error(`Workspace "${slug}" not found`);
    return {
      tenantId: tenant.id,
      tenantName: tenant.name,
      slug: tenant.slug,
      plan: tenant.plan,
      branding: tenant.branding,
    };
  },

  async listPublicTenants(): Promise<Array<{ id: string; name: string; slug: string }>> {
    if (isLiveBackendEnabled()) {
      const res = await apiRequest<{ tenants: Array<{ id: string; name: string; slug: string }> }>(
        '/auth/workspaces'
      );
      return res.tenants;
    }

    const store = loadMockStore();
    return store.tenants.map((t) => ({ id: t.id, name: t.name, slug: t.slug }));
  },

  async verifyInvitationToken(token: string): Promise<InviteVerification> {
    if (isLiveBackendEnabled()) {
      return apiRequest<InviteVerification>(
        `/auth/invitations/verify?token=${encodeURIComponent(token)}`
      );
    }

    const store = loadMockStore();
    const invId = store.inviteTokenMap?.[token.trim()];
    const inv = store.invitations.find((i) => i.id === invId);
    if (!inv) throw new Error('Invitation token is invalid or does not exist');
    if (inv.status !== 'pending') {
      throw new Error(`This invitation has already been ${inv.status}`);
    }
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      throw new Error('This invitation token has expired');
    }

    const tenant = store.tenants.find((t) => t.id === inv.tenantId);
    const role = store.roles.find((r) => r.id === inv.roleId && r.tenantId === inv.tenantId);
    if (!tenant || !role) throw new Error('Target workspace or role no longer exists');

    return {
      invitationId: inv.id,
      email: inv.email,
      roleName: role.name,
      invitedByEmail: inv.invitedByEmail,
      expiresAt: inv.expiresAt,
      existingUser: store.users.some((u) => u.email.toLowerCase() === inv.email.toLowerCase()),
      tenant: {
        tenantId: tenant.id,
        tenantName: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
        branding: tenant.branding,
      },
    };
  },

  async acceptInvitationToken(input: AcceptInviteInput): Promise<AuthSession> {
    if (isLiveBackendEnabled()) {
      return apiRequest<AuthSession>('/auth/invitations/accept', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }

    const store = loadMockStore();
    const invId = store.inviteTokenMap?.[input.token.trim()];
    const inv = store.invitations.find((i) => i.id === invId);
    if (!inv || inv.status !== 'pending') {
      throw new Error('Pending invitation not found or already used');
    }

    const tenant = store.tenants.find((t) => t.id === inv.tenantId)!;
    const role = store.roles.find((r) => r.id === inv.roleId && r.tenantId === inv.tenantId)!;

    let user = store.users.find((u) => u.email.toLowerCase() === inv.email.toLowerCase());
    if (user) {
      if (user.password !== input.password) {
        throw new Error('Incorrect password for existing account');
      }
    } else {
      if (!input.name.trim()) throw new Error('Full name is required');
      if (input.password.length < 8) throw new Error('Password must be at least 8 characters');
      user = {
        id: `usr_${Date.now()}`,
        name: input.name.trim(),
        email: inv.email.toLowerCase(),
        password: input.password,
        title: input.title?.trim() || 'Workspace Member',
        mfaEnabled: false,
      };
      store.users.push(user);
    }

    const nowIso = new Date().toISOString();
    const pendingMember = store.members.find(
      (m) => m.tenantId === tenant.id && m.email.toLowerCase() === inv.email.toLowerCase()
    );
    if (pendingMember) {
      pendingMember.userId = user.id;
      pendingMember.name = input.name.trim() || pendingMember.name || user.name;
      pendingMember.title = input.title?.trim() || pendingMember.title;
      pendingMember.status = 'active';
      pendingMember.lastActiveAt = nowIso;
    } else {
      store.members.unshift({
        id: `mem_${Date.now()}`,
        tenantId: tenant.id,
        userId: user.id,
        name: input.name.trim() || user.name,
        email: inv.email.toLowerCase(),
        title: input.title?.trim() || 'Workspace Member',
        roleId: inv.roleId,
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: nowIso,
        joinedAt: nowIso,
      });
    }

    inv.status = 'accepted';
    saveMockStore(store);

    appendAudit(
      tenant.id,
      user.email,
      role.name,
      'users:accept_invite',
      user.email,
      'allowed',
      `Accepted invitation token and activated ${role.name} membership`
    );

    return createSessionForUser(user.id, tenant.id);
  },

  async updateAccountProfile(
    session: AuthSession,
    updates: AccountProfileUpdate
  ): Promise<AuthSession> {
    if (isLiveBackendEnabled()) {
      return apiRequest<AuthSession>('/account/profile', {
        method: 'PATCH',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify(updates),
      });
    }

    const store = loadMockStore();
    const user = store.users.find((u) => u.id === session.user.id);
    if (!user) throw new Error('User not found');

    const name = updates.name.trim();
    const title = updates.title.trim() || user.title;
    if (!name) throw new Error('Display name is required');

    let rotated = false;
    if (updates.newPassword) {
      if (updates.currentPassword !== user.password) {
        throw new Error('Current password is incorrect');
      }
      if (updates.newPassword.length < 8) {
        throw new Error('New password must be at least 8 characters');
      }
      user.password = updates.newPassword;
      rotated = true;
    }

    user.name = name;
    user.title = title;
    user.mfaEnabled = updates.mfaEnabled;

    store.members.forEach((m) => {
      if (m.userId === user.id) {
        m.name = name;
        if (m.tenantId === session.claims.tenantId) m.title = title;
        if (rotated) m.tokenVersion += 1;
      }
    });
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      user.email,
      session.claims.roleName,
      rotated ? 'account:password_change' : 'account:profile_update',
      user.email,
      'allowed',
      rotated
        ? 'Updated profile & password; rotated tokenVersion'
        : `Updated profile (${name} · MFA ${user.mfaEnabled ? 'enabled' : 'disabled'})`
    );

    return createSessionForUser(user.id, session.claims.tenantId);
  },

  async rotateMySessions(session: AuthSession): Promise<AuthSession> {
    if (isLiveBackendEnabled()) {
      return apiRequest<AuthSession>('/account/revoke-sessions', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
    }

    const store = loadMockStore();
    const member = store.members.find(
      (m) => m.tenantId === session.claims.tenantId && m.userId === session.user.id
    );
    if (!member) throw new Error('Active membership not found');
    member.tokenVersion += 1;
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      session.claims.roleName,
      'auth:rotate_sessions',
      session.user.email,
      'allowed',
      `Rotated tokenVersion to v${member.tokenVersion}; prior JWTs invalidated`
    );

    return createSessionForUser(session.user.id, session.claims.tenantId);
  },

  async simulateTraffic(session: AuthSession, requestsCount = 1250): Promise<Tenant> {
    if (isLiveBackendEnabled()) {
      return apiRequest<Tenant>('/tenant/simulate-traffic', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ requestsCount }),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'dashboard:view',
      'telemetry:ingest',
      `Gateway(${session.claims.tenantSlug})`
    );
    const tenant = store.tenants.find((t) => t.id === session.claims.tenantId)!;
    const delta = Math.max(100, Math.min(25000, requestsCount));
    const errDelta = Math.max(0, Math.round(delta * 0.0012));
    tenant.apiCallsUsed = Math.min(tenant.apiQuotaMonthly, tenant.apiCallsUsed + delta);
    if (tenant.usageSeries.length > 0) {
      const last = tenant.usageSeries[tenant.usageSeries.length - 1];
      last.requests += delta;
      last.errors += errDelta;
    }
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'telemetry:ingest',
      `Gateway(${tenant.slug})`,
      'allowed',
      `Recorded ${delta.toLocaleString()} API requests (${errDelta} errors)`
    );
    return tenant;
  },

  async payInvoice(session: AuthSession, invoiceId: string): Promise<InvoiceRecord> {
    if (isLiveBackendEnabled()) {
      return apiRequest<InvoiceRecord>(`/billing/invoices/${invoiceId}/pay`, {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'billing:manage',
      'billing:pay_invoice',
      `Invoice(${invoiceId})`
    );
    const invoice = store.invoices.find(
      (inv) => inv.id === invoiceId && inv.tenantId === session.claims.tenantId
    );
    if (!invoice) throw new Error('Invoice not found in this tenant');
    invoice.status = 'paid';
    saveMockStore(store);

    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'billing:pay_invoice',
      `Invoice(${invoice.id})`,
      'allowed',
      `Settled invoice ${invoice.id} ($${invoice.amountUsd})`
    );
    return invoice;
  },

  async verifyApiKey(
    session: AuthSession,
    rawKey: string,
    requiredScope?: Permission
  ): Promise<ApiKeyVerifyResult> {
    if (isLiveBackendEnabled()) {
      return apiRequest<ApiKeyVerifyResult>('/api-keys/verify', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ rawKey, requiredScope }),
      });
    }

    const { store, role } = assertTenantPermission(
      session,
      'api_keys:read',
      'api_keys:verify',
      'ApiKey'
    );
    const trimmed = rawKey.trim();
    const keyId = store.apiKeySecretMap?.[trimmed];
    const key = store.apiKeys.find(
      (k) => k.id === keyId && k.tenantId === session.claims.tenantId
    );

    if (!key) {
      const foreign = store.apiKeys.find((k) => k.id === keyId);
      const reason = foreign
        ? `HTTP 403 Forbidden — API key belongs to foreign tenant "${foreign.tenantId}", rejected by tenantId partition.`
        : 'HTTP 401 Unauthorized — SHA-256 digest did not match any key in this tenant.';
      appendAudit(
        session.claims.tenantId,
        session.user.email,
        role.name,
        'api_keys:verify',
        'ApiKey(unknown)',
        'denied',
        reason
      );
      return { valid: false, status: foreign ? 403 : 401, reason };
    }

    if (key.revokedAt) {
      const reason = `HTTP 401 Unauthorized — Key "${key.prefix}" was revoked.`;
      appendAudit(
        session.claims.tenantId,
        session.user.email,
        role.name,
        'api_keys:verify',
        `ApiKey(${key.prefix})`,
        'denied',
        reason
      );
      return { valid: false, status: 401, reason, keyName: key.name, prefix: key.prefix };
    }

    if (requiredScope && !key.scopes.includes(requiredScope)) {
      const reason = `HTTP 403 Forbidden — Key "${key.prefix}" lacks required scope "${requiredScope}".`;
      appendAudit(
        session.claims.tenantId,
        session.user.email,
        role.name,
        'api_keys:verify',
        `ApiKey(${key.prefix})`,
        'denied',
        reason
      );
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
    const tenant = store.tenants.find((t) => t.id === session.claims.tenantId);
    if (tenant) {
      tenant.apiCallsUsed = Math.min(tenant.apiQuotaMonthly, tenant.apiCallsUsed + 1);
    }
    saveMockStore(store);

    const reason = `HTTP 200 OK — Verified SHA-256 digest for "${key.name}" (${key.prefix}) with scope "${requiredScope || 'any'}".`;
    appendAudit(
      session.claims.tenantId,
      session.user.email,
      role.name,
      'api_keys:verify',
      `ApiKey(${key.prefix})`,
      'allowed',
      reason
    );
    return {
      valid: true,
      status: 200,
      reason,
      keyName: key.name,
      prefix: key.prefix,
      scopes: key.scopes,
      apiCallsUsed: tenant?.apiCallsUsed,
    };
  },

  async exportAuditLogs(
    session: AuthSession
  ): Promise<{ tenantId: string; exportedAt: string; logs: AuditLogEntry[] }> {
    if (isLiveBackendEnabled()) {
      return apiRequest<{ tenantId: string; exportedAt: string; logs: AuditLogEntry[] }>(
        '/security/audit-logs/export',
        {
          token: session.accessToken,
          tenantId: session.claims.tenantId,
        }
      );
    }

    const { store } = assertTenantPermission(
      session,
      'audit:read',
      'audit:export',
      `Tenant(${session.claims.tenantSlug})`
    );
    return {
      tenantId: session.claims.tenantId,
      exportedAt: new Date().toISOString(),
      logs: store.auditLogs.filter((l) => l.tenantId === session.claims.tenantId),
    };
  },

  async simulateIsolationProbe(
    session: AuthSession,
    targetTenantId: string
  ): Promise<{ blocked: boolean; reason: string }> {
    if (isLiveBackendEnabled()) {
      return apiRequest<{ blocked: boolean; reason: string }>('/security/probe', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
        body: JSON.stringify({ targetTenantId }),
      });
    }

    assertTenantPermission(
      session,
      'security:inspect',
      'security:probe',
      `Tenant(${targetTenantId})`
    );

    if (targetTenantId !== session.claims.tenantId) {
      const reason = `HTTP 403 Forbidden — X-Tenant-ID "${targetTenantId}" does not match signed JWT claim tenantId "${session.claims.tenantId}". Mongoose tenantIsolationPlugin rejected cross-tenant read.`;
      appendAudit(
        session.claims.tenantId,
        session.user.email,
        session.claims.roleName,
        'security:idor_probe',
        `Tenant(${targetTenantId})`,
        'denied',
        reason
      );
      return { blocked: true, reason };
    }

    return {
      blocked: false,
      reason: `HTTP 200 OK — Query scoped to active JWT tenantId "${session.claims.tenantId}".`,
    };
  },

  async resetDemoData(session?: AuthSession | null): Promise<void> {
    if (isLiveBackendEnabled() && session) {
      await apiRequest('/security/demo/reset', {
        method: 'POST',
        token: session.accessToken,
        tenantId: session.claims.tenantId,
      });
      return;
    }
    resetMockStore();
    createInitialMockStore();
  },
};
