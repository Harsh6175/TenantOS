import { Link } from 'react-router-dom';
import { Building2, Eye, ExternalLink, LogOut, Menu, Moon, RotateCcw, Shield, Sun } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { isLiveBackendEnabled } from '@/lib/apiClient';
import { useTheme } from '@/lib/theme';
import { saasService } from '@/services/saasService';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { session, switchTenant, logout } = useAuth();
  const { snapshot, refreshSnapshot } = useTenant();
  const { activeRole, effectiveRole, setSimulatedRoleId, isSimulatingRole } = useRBAC();
  const { theme, toggleTheme } = useTheme();

  if (!session) return null;

  const liveApi = isLiveBackendEnabled();

  const handleResetDemo = async () => {
    await saasService.resetDemoData(session);
    await refreshSnapshot();
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80 lg:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 lg:hidden"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        {/* Multi-Tenant Workspace Switcher */}
        <div className="flex min-w-0 items-center gap-2">
          <Building2 className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />
          <Select
            value={session.claims.tenantId}
            onValueChange={(val) => void switchTenant(val)}
          >
            <SelectTrigger
              aria-label="Switch active tenant workspace"
              className="h-8 w-[150px] text-xs font-medium sm:w-[230px]"
            >
              <SelectValue placeholder="Select organization" />
            </SelectTrigger>
            <SelectContent>
              {session.workspaces.map((ws) => (
                <SelectItem key={ws.tenantId} value={ws.tenantId}>
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: ws.accentColor }}
                    />
                    <span>{ws.tenantName}</span>
                    <span className="text-[10px] text-muted-foreground">({ws.roleName})</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* JWT Token Version Pill */}
        <Badge
          variant="outline"
          className="hidden font-mono text-[11px] text-muted-foreground md:inline-flex"
        >
          JWT v{session.claims.tokenVersion} · {session.claims.tenantSlug}
        </Badge>

        <Badge
          variant={liveApi ? 'success' : 'outline'}
          className="hidden font-mono text-[10px] lg:inline-flex"
        >
          {liveApi ? 'Live Express API' : 'Browser Store'}
        </Badge>
      </div>

      {/* Right Controls: RBAC Preview + User + Logout */}
      <div className="flex items-center gap-2">
        {/* Admin-only RBAC Role Previewer */}
        {activeRole?.name === 'Admin' && snapshot && (
          <div className="hidden items-center gap-1.5 rounded-brand border border-border bg-muted/40 px-2 py-1 xl:flex">
            <Eye className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[11px] text-muted-foreground">RBAC Preview:</span>
            <Select
              value={effectiveRole?.id || activeRole.id}
              onValueChange={(val) =>
                setSimulatedRoleId(val === activeRole.id ? null : val)
              }
            >
              <SelectTrigger
                aria-label="Preview RBAC permissions as role"
                className="h-6 w-[140px] border-0 bg-transparent px-1.5 text-xs font-medium shadow-none focus:ring-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {snapshot.roles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name} {r.id === activeRole.id ? '(Yours)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <Link
          to="/app/account"
          title="Account & Session Security"
          className="hidden items-center gap-2 rounded-brand border border-border px-2.5 py-1 transition-colors hover:bg-muted/60 sm:flex"
        >
          <Shield className="h-3.5 w-3.5 text-brand-accent" />
          <div className="text-left leading-tight">
            <p className="text-xs font-medium text-foreground">{session.user.name}</p>
            <p className="text-[10px] text-muted-foreground">
              {isSimulatingRole
                ? `Preview: ${effectiveRole?.name}`
                : effectiveRole?.name || session.claims.roleName}
            </p>
          </div>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-muted-foreground" />
          ) : (
            <Moon className="h-4 w-4 text-muted-foreground" />
          )}
        </Button>

        <Button variant="ghost" size="icon" asChild title="View public website">
          <Link to="/" aria-label="View public website">
            <ExternalLink className="h-4 w-4 text-muted-foreground" />
          </Link>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => void handleResetDemo()}
          title="Reset demo tenant data"
          aria-label="Reset demo tenant data"
        >
          <RotateCcw className="h-4 w-4 text-muted-foreground" />
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={logout}
          className="h-8 gap-1.5 text-xs"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
      </div>
    </header>
  );
}
