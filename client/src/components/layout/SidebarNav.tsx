import { NavLink } from 'react-router-dom';
import {
  Activity,
  CreditCard,
  Globe,
  Layers,
  Lock,
  Palette,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { NAV_ITEMS } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: Activity,
  users: Users,
  roles: ShieldCheck,
  branding: Palette,
  billing: CreditCard,
  security: Lock,
};

interface SidebarNavProps {
  onNavigate?: () => void;
}

export function SidebarNav({ onNavigate }: SidebarNavProps) {
  const { snapshot } = useTenant();
  const { can, effectiveRole, effectivePermissions } = useRBAC();
  const tenant = snapshot?.tenant;

  const visibleItems = NAV_ITEMS.filter((item) => can(item.requiredPermissions));
  const hiddenCount = NAV_ITEMS.length - visibleItems.length;

  return (
    <div className="flex h-full flex-col bg-card">
      {/* Tenant Brand Header */}
      <div className="flex h-14 items-center gap-3 border-b border-border px-4">
        {tenant?.branding.logoUrl ? (
          <img
            src={tenant.branding.logoUrl}
            alt={`${tenant.branding.companyName} logo`}
            className="h-8 w-8 shrink-0 rounded-brand border border-border bg-white object-contain p-0.5"
          />
        ) : (
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-brand text-xs font-bold tracking-tight shadow-sm"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-fg)',
            }}
          >
            {tenant?.branding.logoText || 'TO'}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-tight text-foreground">
            {tenant?.branding.companyName || 'TenantOS'}
          </p>
          <p className="flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground">
            <Globe className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{tenant?.branding.customDomain || 'app.tenantos.io'}</span>
          </p>
        </div>
      </div>

      {/* Permission-Filtered Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Workspace Modules
          </span>
          <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px]">
            {visibleItems.length}/{NAV_ITEMS.length}
          </Badge>
        </div>

        <nav className="space-y-1" aria-label="Primary Workspace Navigation">
          {visibleItems.map((item) => {
            const Icon = ICON_MAP[item.id] || Layers;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/app'}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-brand px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-brand-tint text-brand-accent'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {hiddenCount > 0 && (
          <div className="mt-5 rounded-brand border border-dashed border-border bg-muted/40 p-3">
            <p className="text-xs font-medium text-foreground">
              {hiddenCount} module{hiddenCount > 1 ? 's' : ''} hidden by RBAC
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              Role <span className="font-medium text-foreground">{effectiveRole?.name}</span>{' '}
              holds {effectivePermissions.length} active permission scopes.
            </p>
          </div>
        )}
      </div>

      {/* Tenant Isolation Footer Pill */}
      <div className="space-y-2 border-t border-border p-3">
        <NavLink
          to="/app/account"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-brand px-3 py-2 text-xs font-medium transition-colors',
              isActive
                ? 'bg-brand-tint text-brand-accent'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )
          }
        >
          <UserCog className="h-4 w-4 shrink-0" />
          <span>Account & Sessions</span>
        </NavLink>
        <div className="rounded-brand border border-border bg-muted/40 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">Tenant ID</span>
            <Badge variant="brand" className="px-1.5 py-0 text-[10px] uppercase">
              {tenant?.plan || 'enterprise'}
            </Badge>
          </div>
          <p className="mt-1 truncate font-mono text-xs text-foreground">
            {tenant?.id || '—'} · {tenant?.region || 'us-east-1'}
          </p>
        </div>
      </div>
    </div>
  );
}
