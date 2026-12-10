import { Permission, PermissionDefinition } from '@/types/saas';

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  {
    key: 'dashboard:view',
    resource: 'Dashboard',
    label: 'View Dashboard',
    description: 'Access tenant KPI telemetry and usage overview.',
  },
  {
    key: 'dashboard:export',
    resource: 'Dashboard',
    label: 'Export Reports',
    description: 'Download CSV and JSON tenant telemetry exports.',
  },
  {
    key: 'users:read',
    resource: 'Users',
    label: 'View Members',
    description: 'Read tenant member directory and invitation statuses.',
  },
  {
    key: 'users:invite',
    resource: 'Users',
    label: 'Invite Users',
    description: 'Generate expiring invitation tokens for new members.',
  },
  {
    key: 'users:update_role',
    resource: 'Users',
    label: 'Change Member Roles',
    description: 'Reassign roles and trigger session tokenVersion rotation.',
  },
  {
    key: 'users:suspend',
    resource: 'Users',
    label: 'Suspend / Reactivate',
    description: 'Temporarily block or restore tenant member access.',
  },
  {
    key: 'users:remove',
    resource: 'Users',
    label: 'Remove Members',
    description: 'Permanently revoke workspace membership.',
  },
  {
    key: 'roles:read',
    resource: 'Roles',
    label: 'View Roles & Matrix',
    description: 'Inspect system and custom roles with permission sets.',
  },
  {
    key: 'roles:create',
    resource: 'Roles',
    label: 'Create Custom Roles',
    description: 'Define new tenant-scoped custom RBAC roles.',
  },
  {
    key: 'roles:update',
    resource: 'Roles',
    label: 'Edit Role Permissions',
    description: 'Modify granular permission toggles on custom roles.',
  },
  {
    key: 'roles:delete',
    resource: 'Roles',
    label: 'Delete Custom Roles',
    description: 'Delete unused non-system custom roles.',
  },
  {
    key: 'branding:read',
    resource: 'Branding',
    label: 'View White-Label Config',
    description: 'Inspect company theme, logo mark, and domain settings.',
  },
  {
    key: 'branding:write',
    resource: 'Branding',
    label: 'Modify Branding',
    description: 'Update white-label palette, domain, and UI radius.',
  },
  {
    key: 'billing:read',
    resource: 'Billing',
    label: 'View Billing & Usage',
    description: 'Monitor plan quotas, API volume, and invoices.',
  },
  {
    key: 'billing:manage',
    resource: 'Billing',
    label: 'Manage Subscription',
    description: 'Upgrade or downgrade tenant subscription tier.',
  },
  {
    key: 'api_keys:read',
    resource: 'API Keys',
    label: 'View API Keys',
    description: 'List active and revoked scoped tenant API keys.',
  },
  {
    key: 'api_keys:create',
    resource: 'API Keys',
    label: 'Issue API Keys',
    description: 'Generate new SHA-256 hashed tenant API keys.',
  },
  {
    key: 'api_keys:revoke',
    resource: 'API Keys',
    label: 'Revoke API Keys',
    description: 'Immediately invalidate existing tenant API credentials.',
  },
  {
    key: 'audit:read',
    resource: 'Audit & Security',
    label: 'Read Audit Logs',
    description: 'View tenant-isolated security and admin activity trail.',
  },
  {
    key: 'security:inspect',
    resource: 'Audit & Security',
    label: 'Isolation Inspector',
    description: 'Inspect JWT claims and run cross-tenant IDOR verification.',
  },
];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_CATALOG.map((p) => p.key);

export function hasPermission(
  granted: Permission[],
  required?: Permission | Permission[]
): boolean {
  if (!required) return true;
  if (Array.isArray(required)) {
    return required.every((perm) => granted.includes(perm));
  }
  return granted.includes(required);
}

export function hasAnyPermission(granted: Permission[], anyOf: Permission[]): boolean {
  if (anyOf.length === 0) return true;
  return anyOf.some((perm) => granted.includes(perm));
}

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  requiredPermissions: Permission[];
  badge?: string;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Overview',
    path: '/app',
    requiredPermissions: ['dashboard:view'],
  },
  {
    id: 'users',
    label: 'Users & Invites',
    path: '/app/users',
    requiredPermissions: ['users:read'],
  },
  {
    id: 'roles',
    label: 'Roles & RBAC',
    path: '/app/roles',
    requiredPermissions: ['roles:read'],
  },
  {
    id: 'branding',
    label: 'White-Labeling',
    path: '/app/branding',
    requiredPermissions: ['branding:read'],
  },
  {
    id: 'billing',
    label: 'Billing & API Usage',
    path: '/app/billing',
    requiredPermissions: ['billing:read'],
  },
  {
    id: 'security',
    label: 'Isolation & Audit',
    path: '/app/security',
    requiredPermissions: ['audit:read'],
  },
];
