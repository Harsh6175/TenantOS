export type Permission =
  | 'dashboard:view'
  | 'dashboard:export'
  | 'users:read'
  | 'users:invite'
  | 'users:update_role'
  | 'users:suspend'
  | 'users:remove'
  | 'roles:read'
  | 'roles:create'
  | 'roles:update'
  | 'roles:delete'
  | 'branding:read'
  | 'branding:write'
  | 'billing:read'
  | 'billing:manage'
  | 'api_keys:read'
  | 'api_keys:create'
  | 'api_keys:revoke'
  | 'audit:read'
  | 'security:inspect';

export interface PermissionDefinition {
  key: Permission;
  resource: 'Dashboard' | 'Users' | 'Roles' | 'Branding' | 'Billing' | 'API Keys' | 'Audit & Security';
  label: string;
  description: string;
}

export type RadiusPreset = 'sharp' | 'soft' | 'round';
export type SurfaceTheme = 'light' | 'slate';
export type PlanTier = 'starter' | 'growth' | 'enterprise';

export interface TenantBranding {
  companyName: string;
  tagline: string;
  customDomain: string;
  supportEmail: string;
  logoText: string;
  logoUrl?: string;
  primaryColor: string;
  accentColor: string;
  surfaceTheme?: SurfaceTheme;
  radius: RadiusPreset;
}

export interface DailyApiUsage {
  day: string;
  requests: number;
  errors: number;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: PlanTier;
  status: 'active' | 'trial' | 'suspended';
  seatsLimit: number;
  apiQuotaMonthly: number;
  apiCallsUsed: number;
  monthlySpendUsd: number;
  activeDeployments: number;
  p95LatencyMs: number;
  uptimePct: number;
  region: string;
  branding: TenantBranding;
  usageSeries: DailyApiUsage[];
}

export interface Role {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: Permission[];
}

export interface TenantMember {
  id: string;
  tenantId: string;
  userId: string;
  name: string;
  email: string;
  title: string;
  roleId: string;
  status: 'active' | 'suspended' | 'pending';
  tokenVersion: number;
  lastActiveAt: string;
  joinedAt: string;
}

export interface Invitation {
  id: string;
  tenantId: string;
  email: string;
  roleId: string;
  invitedByEmail: string;
  tokenPreview: string;
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: string;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  tenantId: string;
  name: string;
  prefix: string;
  scopes: Permission[];
  createdByEmail: string;
  lastUsedAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface InvoiceRecord {
  id: string;
  tenantId: string;
  period: string;
  amountUsd: number;
  status: 'paid' | 'open';
  issuedAt: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resource: string;
  outcome: 'allowed' | 'denied';
  ipAddress: string;
  detail: string;
  createdAt: string;
}

export interface UserIdentity {
  id: string;
  name: string;
  email: string;
  title: string;
  mfaEnabled: boolean;
}

export interface WorkspaceMembershipSummary {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  roleId: string;
  roleName: string;
  primaryColor: string;
  accentColor: string;
  logoText: string;
}

export interface JwtClaims {
  sub: string;
  email: string;
  tenantId: string;
  tenantSlug: string;
  roleId: string;
  roleName: string;
  tokenVersion: number;
  iat: number;
  exp: number;
}

export interface AuthSession {
  accessToken: string;
  claims: JwtClaims;
  user: UserIdentity;
  workspaces: WorkspaceMembershipSummary[];
}

export interface TenantSnapshot {
  tenant: Tenant;
  roles: Role[];
  members: TenantMember[];
  invitations: Invitation[];
  apiKeys: ApiKeyRecord[];
  invoices: InvoiceRecord[];
  auditLogs: AuditLogEntry[];
}

export interface WorkspaceSignupInput {
  companyName: string;
  slug: string;
  plan: PlanTier;
  region: string;
  primaryColor: string;
  accentColor: string;
  adminName: string;
  adminEmail: string;
  password: string;
}

export interface PortalBrandingInfo {
  tenantId: string;
  tenantName: string;
  slug: string;
  plan: PlanTier;
  branding: TenantBranding;
}

export interface InviteVerification {
  invitationId: string;
  email: string;
  roleName: string;
  invitedByEmail: string;
  expiresAt: string;
  tenant: PortalBrandingInfo;
  existingUser: boolean;
}

export interface AcceptInviteInput {
  token: string;
  name: string;
  password: string;
  title?: string;
}

export interface AccountProfileUpdate {
  name: string;
  title: string;
  mfaEnabled: boolean;
  currentPassword?: string;
  newPassword?: string;
}

export interface ApiKeyVerifyResult {
  valid: boolean;
  status: number;
  reason: string;
  keyName?: string;
  prefix?: string;
  scopes?: Permission[];
  apiCallsUsed?: number;
}
