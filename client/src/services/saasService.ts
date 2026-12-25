import { apiRequest, isLiveBackendEnabled } from '@/lib/apiClient';
import {
  createInitialMockStore,
  loadMockStore,
  resetMockStore,
  saveMockStore,
} from '@/services/mockDatabase';
import {
  ApiKeyRecord,
  AuditLogEntry,
  AuthSession,
  Invitation,
  JwtClaims,
  Permission,
  PlanTier,
  Role,
  TenantBranding,
  TenantMember,
  TenantSnapshot,
  WorkspaceMembershipSummary,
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
    updates: { name: string; email: string; roleId: string }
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

  async simulateIsolationProbe(
    session: AuthSession,
    targetTenantId: string
  ): Promise<{ blocked: boolean; reason: string }> {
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

  resetDemoData(): void {
    resetMockStore();
    createInitialMockStore();
  },
};
