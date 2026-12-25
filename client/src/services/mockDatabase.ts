import { ALL_PERMISSIONS } from '@/lib/permissions';
import {
  ApiKeyRecord,
  AuditLogEntry,
  Invitation,
  InvoiceRecord,
  Permission,
  Role,
  Tenant,
  TenantMember,
  UserIdentity,
} from '@/types/saas';

export interface MockStoreState {
  tenants: Tenant[];
  users: Array<UserIdentity & { password: string }>;
  roles: Role[];
  members: TenantMember[];
  invitations: Invitation[];
  apiKeys: ApiKeyRecord[];
  invoices: InvoiceRecord[];
  auditLogs: AuditLogEntry[];
  inviteTokenMap?: Record<string, string>;
  apiKeySecretMap?: Record<string, string>;
}

const STORAGE_KEY = 'tenantos_saas_store_v1';

const ADMIN_PERMS: Permission[] = [...ALL_PERMISSIONS];

const MANAGER_PERMS: Permission[] = [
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
];

const VIEWER_PERMS: Permission[] = [
  'dashboard:view',
  'users:read',
  'roles:read',
  'branding:read',
  'billing:read',
];

const BILLING_AUDITOR_PERMS: Permission[] = [
  'dashboard:view',
  'dashboard:export',
  'billing:read',
  'billing:manage',
  'audit:read',
];

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
const daysFromNow = (d: number) => new Date(Date.now() + d * 86400_000).toISOString();

export function createInitialMockStore(): MockStoreState {
  return {
    tenants: [
      {
        id: 'ten_acme',
        name: 'Acme Cloud Corp',
        slug: 'acme-cloud',
        plan: 'enterprise',
        status: 'active',
        seatsLimit: 50,
        apiQuotaMonthly: 250000,
        apiCallsUsed: 184220,
        monthlySpendUsd: 1290,
        activeDeployments: 18,
        p95LatencyMs: 41,
        uptimePct: 99.98,
        region: 'us-east-1',
        branding: {
          companyName: 'Acme Cloud',
          tagline: 'Distributed Compute & Telemetry Fabric',
          customDomain: 'portal.acmecloud.io',
          supportEmail: 'ops@acmecloud.example',
          logoText: 'AC',
          primaryColor: '#0F172A',
          accentColor: '#0284C7',
          surfaceTheme: 'light',
          radius: 'soft',
        },
        usageSeries: [
          { day: 'Mon', requests: 24100, errors: 18 },
          { day: 'Tue', requests: 27450, errors: 22 },
          { day: 'Wed', requests: 31200, errors: 14 },
          { day: 'Thu', requests: 29800, errors: 19 },
          { day: 'Fri', requests: 33400, errors: 26 },
          { day: 'Sat', requests: 19520, errors: 9 },
          { day: 'Sun', requests: 18750, errors: 11 },
        ],
      },
      {
        id: 'ten_northstar',
        name: 'Northstar Logistics',
        slug: 'northstar',
        plan: 'growth',
        status: 'active',
        seatsLimit: 25,
        apiQuotaMonthly: 100000,
        apiCallsUsed: 62480,
        monthlySpendUsd: 390,
        activeDeployments: 7,
        p95LatencyMs: 54,
        uptimePct: 99.95,
        region: 'eu-central-1',
        branding: {
          companyName: 'Northstar Freight OS',
          tagline: 'Real-Time Fleet & Customs Routing',
          customDomain: 'console.northstar.example',
          supportEmail: 'help@northstar.example',
          logoText: 'NS',
          primaryColor: '#064E3B',
          accentColor: '#059669',
          surfaceTheme: 'light',
          radius: 'sharp',
        },
        usageSeries: [
          { day: 'Mon', requests: 8100, errors: 12 },
          { day: 'Tue', requests: 9400, errors: 8 },
          { day: 'Wed', requests: 10200, errors: 15 },
          { day: 'Thu', requests: 9850, errors: 6 },
          { day: 'Fri', requests: 11430, errors: 9 },
          { day: 'Sat', requests: 6900, errors: 4 },
          { day: 'Sun', requests: 6600, errors: 3 },
        ],
      },
      {
        id: 'ten_meridian',
        name: 'Meridian BioLabs',
        slug: 'meridian',
        plan: 'starter',
        status: 'trial',
        seatsLimit: 10,
        apiQuotaMonthly: 50000,
        apiCallsUsed: 14350,
        monthlySpendUsd: 99,
        activeDeployments: 3,
        p95LatencyMs: 63,
        uptimePct: 99.91,
        region: 'us-west-2',
        branding: {
          companyName: 'Meridian Portal',
          tagline: 'Clinical Sample Tracking & Compliance',
          customDomain: 'app.meridianbio.example',
          supportEmail: 'compliance@meridianbio.example',
          logoText: 'MB',
          primaryColor: '#18181B',
          accentColor: '#D97706',
          surfaceTheme: 'light',
          radius: 'round',
        },
        usageSeries: [
          { day: 'Mon', requests: 1850, errors: 2 },
          { day: 'Tue', requests: 2100, errors: 4 },
          { day: 'Wed', requests: 2450, errors: 3 },
          { day: 'Thu', requests: 2300, errors: 1 },
          { day: 'Fri', requests: 2650, errors: 5 },
          { day: 'Sat', requests: 1520, errors: 1 },
          { day: 'Sun', requests: 1480, errors: 0 },
        ],
      },
    ],
    users: [
      {
        id: 'usr_maya',
        name: 'Maya Lin',
        email: 'maya@acme.io',
        password: 'Password123!',
        title: 'VP of Platform Engineering',
        mfaEnabled: true,
      },
      {
        id: 'usr_liam',
        name: 'Liam O’Connor',
        email: 'liam@acme.io',
        password: 'Password123!',
        title: 'Operations Manager',
        mfaEnabled: true,
      },
      {
        id: 'usr_noah',
        name: 'Noah Patel',
        email: 'noah@acme.io',
        password: 'Password123!',
        title: 'Compliance Analyst',
        mfaEnabled: false,
      },
      {
        id: 'usr_elena',
        name: 'Elena Vance',
        email: 'elena@northstar.io',
        password: 'Password123!',
        title: 'Head of Logistics IT',
        mfaEnabled: true,
      },
      {
        id: 'usr_samir',
        name: 'Samir Rao',
        email: 'samir@meridian.io',
        password: 'Password123!',
        title: 'Lab Systems Director',
        mfaEnabled: true,
      },
    ],
    roles: [
      // Acme Cloud roles
      {
        id: 'rol_acme_admin',
        tenantId: 'ten_acme',
        name: 'Admin',
        description: 'Full tenant control including RBAC, white-labeling, billing, and isolation audits.',
        isSystem: true,
        permissions: ADMIN_PERMS,
      },
      {
        id: 'rol_acme_manager',
        tenantId: 'ten_acme',
        name: 'Manager',
        description: 'Manage team members, invitations, branding, and API keys without billing or role deletion.',
        isSystem: true,
        permissions: MANAGER_PERMS,
      },
      {
        id: 'rol_acme_viewer',
        tenantId: 'ten_acme',
        name: 'Viewer',
        description: 'Read-only access to dashboards, member directory, and billing usage summaries.',
        isSystem: true,
        permissions: VIEWER_PERMS,
      },
      {
        id: 'rol_acme_auditor',
        tenantId: 'ten_acme',
        name: 'Billing Auditor',
        description: 'Custom role scoped strictly to billing exports, plan reviews, and audit trails.',
        isSystem: false,
        permissions: BILLING_AUDITOR_PERMS,
      },
      // Northstar roles
      {
        id: 'rol_ns_admin',
        tenantId: 'ten_northstar',
        name: 'Admin',
        description: 'Full control over Northstar Logistics workspace.',
        isSystem: true,
        permissions: ADMIN_PERMS,
      },
      {
        id: 'rol_ns_manager',
        tenantId: 'ten_northstar',
        name: 'Manager',
        description: 'Operational manager for fleet and team workflows.',
        isSystem: true,
        permissions: MANAGER_PERMS,
      },
      {
        id: 'rol_ns_viewer',
        tenantId: 'ten_northstar',
        name: 'Viewer',
        description: 'Read-only telemetry and directory access.',
        isSystem: true,
        permissions: VIEWER_PERMS,
      },
      // Meridian roles
      {
        id: 'rol_mer_admin',
        tenantId: 'ten_meridian',
        name: 'Admin',
        description: 'Full administrative access for Meridian BioLabs.',
        isSystem: true,
        permissions: ADMIN_PERMS,
      },
      {
        id: 'rol_mer_manager',
        tenantId: 'ten_meridian',
        name: 'Manager',
        description: 'Lab team and branding management.',
        isSystem: true,
        permissions: MANAGER_PERMS,
      },
      {
        id: 'rol_mer_viewer',
        tenantId: 'ten_meridian',
        name: 'Viewer',
        description: 'Read-only lab compliance viewer.',
        isSystem: true,
        permissions: VIEWER_PERMS,
      },
    ],
    members: [
      // Acme Cloud memberships
      {
        id: 'mem_1',
        tenantId: 'ten_acme',
        userId: 'usr_maya',
        name: 'Maya Lin',
        email: 'maya@acme.io',
        title: 'VP of Platform Engineering',
        roleId: 'rol_acme_admin',
        status: 'active',
        tokenVersion: 4,
        lastActiveAt: hoursAgo(0.2),
        joinedAt: daysAgo(140),
      },
      {
        id: 'mem_2',
        tenantId: 'ten_acme',
        userId: 'usr_liam',
        name: 'Liam O’Connor',
        email: 'liam@acme.io',
        title: 'Operations Manager',
        roleId: 'rol_acme_manager',
        status: 'active',
        tokenVersion: 2,
        lastActiveAt: hoursAgo(2),
        joinedAt: daysAgo(92),
      },
      {
        id: 'mem_3',
        tenantId: 'ten_acme',
        userId: 'usr_noah',
        name: 'Noah Patel',
        email: 'noah@acme.io',
        title: 'Compliance Analyst',
        roleId: 'rol_acme_viewer',
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: hoursAgo(6),
        joinedAt: daysAgo(45),
      },
      {
        id: 'mem_4',
        tenantId: 'ten_acme',
        userId: 'usr_claire',
        name: 'Claire Bennett',
        email: 'claire.finance@acme.io',
        title: 'FinOps Controller',
        roleId: 'rol_acme_auditor',
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: hoursAgo(14),
        joinedAt: daysAgo(28),
      },
      // Northstar memberships (Maya is Manager here!)
      {
        id: 'mem_5',
        tenantId: 'ten_northstar',
        userId: 'usr_elena',
        name: 'Elena Vance',
        email: 'elena@northstar.io',
        title: 'Head of Logistics IT',
        roleId: 'rol_ns_admin',
        status: 'active',
        tokenVersion: 3,
        lastActiveAt: hoursAgo(1),
        joinedAt: daysAgo(110),
      },
      {
        id: 'mem_6',
        tenantId: 'ten_northstar',
        userId: 'usr_maya',
        name: 'Maya Lin',
        email: 'maya@acme.io',
        title: 'External Architecture Advisor',
        roleId: 'rol_ns_manager',
        status: 'active',
        tokenVersion: 2,
        lastActiveAt: hoursAgo(5),
        joinedAt: daysAgo(60),
      },
      {
        id: 'mem_7',
        tenantId: 'ten_northstar',
        userId: 'usr_tariq',
        name: 'Tariq Hassan',
        email: 'tariq@northstar.io',
        title: 'Dispatch Supervisor',
        roleId: 'rol_ns_viewer',
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: daysAgo(1),
        joinedAt: daysAgo(30),
      },
      // Meridian memberships (Maya is Viewer here!)
      {
        id: 'mem_8',
        tenantId: 'ten_meridian',
        userId: 'usr_samir',
        name: 'Samir Rao',
        email: 'samir@meridian.io',
        title: 'Lab Systems Director',
        roleId: 'rol_mer_admin',
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: hoursAgo(3),
        joinedAt: daysAgo(20),
      },
      {
        id: 'mem_9',
        tenantId: 'ten_meridian',
        userId: 'usr_maya',
        name: 'Maya Lin',
        email: 'maya@acme.io',
        title: 'Security Reviewer',
        roleId: 'rol_mer_viewer',
        status: 'active',
        tokenVersion: 1,
        lastActiveAt: daysAgo(2),
        joinedAt: daysAgo(12),
      },
    ],
    invitations: [
      {
        id: 'inv_1',
        tenantId: 'ten_acme',
        email: 'devon.sre@acme.io',
        roleId: 'rol_acme_manager',
        invitedByEmail: 'maya@acme.io',
        tokenPreview: 'inv_tok_84f1...e92a',
        status: 'pending',
        expiresAt: daysFromNow(6),
        createdAt: daysAgo(1),
      },
      {
        id: 'inv_2',
        tenantId: 'ten_northstar',
        email: 'ops.lead@northstar.io',
        roleId: 'rol_ns_viewer',
        invitedByEmail: 'elena@northstar.io',
        tokenPreview: 'inv_tok_19c4...77b0',
        status: 'pending',
        expiresAt: daysFromNow(5),
        createdAt: daysAgo(2),
      },
    ],
    apiKeys: [
      {
        id: 'key_1',
        tenantId: 'ten_acme',
        name: 'Production Ingestion Worker',
        prefix: 'tos_live_ac_94f2',
        scopes: ['dashboard:view', 'api_keys:read', 'audit:read'],
        createdByEmail: 'maya@acme.io',
        lastUsedAt: hoursAgo(0.4),
        createdAt: daysAgo(40),
        revokedAt: null,
      },
      {
        id: 'key_2',
        tenantId: 'ten_acme',
        name: 'Billing Warehouse Sync',
        prefix: 'tos_live_ac_31d8',
        scopes: ['billing:read', 'dashboard:export'],
        createdByEmail: 'claire.finance@acme.io',
        lastUsedAt: hoursAgo(8),
        createdAt: daysAgo(19),
        revokedAt: null,
      },
      {
        id: 'key_3',
        tenantId: 'ten_northstar',
        name: 'Customs Webhook Relay',
        prefix: 'tos_live_ns_77a1',
        scopes: ['dashboard:view', 'audit:read'],
        createdByEmail: 'elena@northstar.io',
        lastUsedAt: hoursAgo(1.5),
        createdAt: daysAgo(25),
        revokedAt: null,
      },
      {
        id: 'key_4',
        tenantId: 'ten_meridian',
        name: 'LIMS Export Connector',
        prefix: 'tos_live_mb_52e9',
        scopes: ['dashboard:view'],
        createdByEmail: 'samir@meridian.io',
        lastUsedAt: daysAgo(1),
        createdAt: daysAgo(10),
        revokedAt: null,
      },
    ],
    invoices: [
      { id: 'INV-2026-12', tenantId: 'ten_acme', period: 'Dec 2026', amountUsd: 1290, status: 'open', issuedAt: daysAgo(4) },
      { id: 'INV-2026-11', tenantId: 'ten_acme', period: 'Nov 2026', amountUsd: 1290, status: 'paid', issuedAt: daysAgo(34) },
      { id: 'INV-2026-10', tenantId: 'ten_acme', period: 'Oct 2026', amountUsd: 1140, status: 'paid', issuedAt: daysAgo(64) },
      { id: 'INV-NS-12', tenantId: 'ten_northstar', period: 'Dec 2026', amountUsd: 390, status: 'paid', issuedAt: daysAgo(5) },
      { id: 'INV-NS-11', tenantId: 'ten_northstar', period: 'Nov 2026', amountUsd: 390, status: 'paid', issuedAt: daysAgo(35) },
      { id: 'INV-MB-12', tenantId: 'ten_meridian', period: 'Dec 2026', amountUsd: 99, status: 'paid', issuedAt: daysAgo(6) },
    ],
    auditLogs: [
      {
        id: 'aud_1',
        tenantId: 'ten_acme',
        actorEmail: 'maya@acme.io',
        actorRole: 'Admin',
        action: 'roles:create',
        resource: 'Role(Billing Auditor)',
        outcome: 'allowed',
        ipAddress: '104.28.14.92',
        detail: 'Created custom role with 5 granular permissions',
        createdAt: hoursAgo(3),
      },
      {
        id: 'aud_2',
        tenantId: 'ten_acme',
        actorEmail: 'liam@acme.io',
        actorRole: 'Manager',
        action: 'users:invite',
        resource: 'devon.sre@acme.io',
        outcome: 'allowed',
        ipAddress: '104.28.14.92',
        detail: 'Issued 7-day SHA-256 hashed invitation token',
        createdAt: hoursAgo(12),
      },
      {
        id: 'aud_3',
        tenantId: 'ten_acme',
        actorEmail: 'noah@acme.io',
        actorRole: 'Viewer',
        action: 'billing:manage',
        resource: 'Plan(enterprise)',
        outcome: 'denied',
        ipAddress: '172.16.40.18',
        detail: 'Blocked by RBAC guard: missing billing:manage permission',
        createdAt: hoursAgo(18),
      },
      {
        id: 'aud_4',
        tenantId: 'ten_northstar',
        actorEmail: 'elena@northstar.io',
        actorRole: 'Admin',
        action: 'branding:write',
        resource: 'TenantBranding(northstar)',
        outcome: 'allowed',
        ipAddress: '195.12.88.4',
        detail: 'Updated custom domain to console.northstar.example',
        createdAt: hoursAgo(7),
      },
      {
        id: 'aud_5',
        tenantId: 'ten_meridian',
        actorEmail: 'samir@meridian.io',
        actorRole: 'Admin',
        action: 'api_keys:create',
        resource: 'ApiKey(tos_live_mb_52e9)',
        outcome: 'allowed',
        ipAddress: '64.23.190.11',
        detail: 'Generated tenant-scoped API credential',
        createdAt: daysAgo(1),
      },
    ],
    inviteTokenMap: {
      tos_inv_demo_acme_devon_84f1e92a: 'inv_1',
      tos_inv_demo_northstar_ops_19c477b0: 'inv_2',
    },
    apiKeySecretMap: {
      tos_live_ac_94f2_demo_ingestion_secret: 'key_1',
      tos_live_ac_31d8_demo_billing_secret: 'key_2',
      tos_live_ns_77a1_demo_customs_secret: 'key_3',
      tos_live_mb_52e9_demo_lims_secret: 'key_4',
    },
  };
}

export function loadMockStore(): MockStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialMockStore();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as MockStoreState;
  } catch {
    return createInitialMockStore();
  }
}

export function saveMockStore(state: MockStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function resetMockStore(): MockStoreState {
  const initial = createInitialMockStore();
  saveMockStore(initial);
  return initial;
}
