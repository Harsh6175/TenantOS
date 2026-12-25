export const ALL_PERMISSIONS = [
  'dashboard:view',
  'dashboard:export',
  'users:read',
  'users:invite',
  'users:update_role',
  'users:suspend',
  'users:remove',
  'roles:read',
  'roles:create',
  'roles:update',
  'roles:delete',
  'branding:read',
  'branding:write',
  'billing:read',
  'billing:manage',
  'api_keys:read',
  'api_keys:create',
  'api_keys:revoke',
  'audit:read',
  'security:inspect',
];

export const ADMIN_PERMS = [...ALL_PERMISSIONS];

export const MANAGER_PERMS = [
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

export const VIEWER_PERMS = [
  'dashboard:view',
  'users:read',
  'roles:read',
  'branding:read',
  'billing:read',
];

export const BILLING_AUDITOR_PERMS = [
  'dashboard:view',
  'dashboard:export',
  'billing:read',
  'billing:manage',
  'audit:read',
];

export const PLAN_SPECS = {
  starter: { seats: 10, quota: 50000, spend: 99 },
  growth: { seats: 25, quota: 100000, spend: 390 },
  enterprise: { seats: 50, quota: 250000, spend: 1290 },
};
