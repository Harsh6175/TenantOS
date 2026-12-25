import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { formatCurrency, formatNumber, formatRelativeTime } from '@/lib/utils';
import { buildDashboardMockData } from '@/services/dashboardMockData';
import { ApiUsageChart } from '@/components/shared/ApiUsageChart';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function DashboardPage() {
  const { session } = useAuth();
  const { snapshot, isLoading, refreshSnapshot, simulateTraffic } = useTenant();
  const { can, effectiveRole, effectivePermissions } = useRBAC();
  const [exportStatus, setExportStatus] = useState<StatusBanner | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  if (isLoading && !snapshot) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading tenant telemetry...
      </div>
    );
  }

  if (!snapshot || !session) {
    return (
      <EmptyState
        title="Workspace snapshot unavailable"
        description="Select a valid tenant workspace or sign in again to load telemetry."
      />
    );
  }

  const { tenant, members, roles, auditLogs } = snapshot;
  const activeMembersList = members.filter((m) => m.status === 'active');
  const dashboard = buildDashboardMockData(snapshot, refreshTick);
  const { stats, series } = dashboard;

  const roleNameById = (roleId: string) =>
    roles.find((r) => r.id === roleId)?.name || 'Member';

  const handleRefreshDashboard = async () => {
    setIsRefreshing(true);
    try {
      await refreshSnapshot();
      setRefreshTick((tick) => tick + 1);
      setExportStatus({
        type: 'ok',
        text: 'Dashboard telemetry refreshed from the demo tenant data source.',
      });
    } catch (err) {
      setExportStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to refresh dashboard telemetry.',
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSimulateTraffic = async () => {
    setIsSimulating(true);
    try {
      await simulateTraffic(1250);
      setExportStatus({
        type: 'ok',
        text: 'Recorded +1,250 API requests against tenant gateway quota and audit ledger.',
      });
    } catch (err) {
      setExportStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to simulate API traffic.',
      });
    } finally {
      setIsSimulating(false);
    }
  };

  const handleExportTelemetry = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      tenantId: tenant.id,
      tenantName: tenant.name,
      plan: tenant.plan,
      stats,
      usage: {
        window: `${series.length} days`,
        totals: dashboard.totals,
        series,
      },
      activeMembers: activeMembersList.length,
      recentAuditLogs: auditLogs.slice(0, 10),
    };
    const fileName = `${tenant.slug}-telemetry-export.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setExportStatus({
      type: 'ok',
      text: `Exported ${fileName} (${series.length} daily records, ${dashboard.totals.requests.toLocaleString()} requests).`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {tenant.branding.companyName} Overview
            </h1>
            <Badge variant="brand" className="uppercase">
              {tenant.plan}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {tenant.branding.tagline} · Isolated partition{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              {tenant.id}
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs">
            Region: {tenant.region}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSimulateTraffic()}
            disabled={isSimulating || isLoading}
            title="Simulate +1,250 API requests"
          >
            <Zap className="h-3.5 w-3.5 text-brand-accent" />
            {isSimulating ? 'Recording...' : 'Simulate Traffic'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRefreshDashboard()}
            disabled={isRefreshing || isLoading}
            title="Refresh dashboard telemetry"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {can('dashboard:export') && (
            <Button variant="outline" size="sm" onClick={handleExportTelemetry}>
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
          )}
        </div>
      </div>

      <StatusAlert status={exportStatus} onDismiss={() => setExportStatus(null)} />

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="interactive-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monthly API Usage
            </CardTitle>
            <Activity className="h-4 w-4 text-brand-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">
              {formatNumber(stats.monthlyApiCalls)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              of {formatNumber(stats.monthlyQuota)} quota ({stats.quotaPct}%)
            </p>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${stats.quotaPct}%`, backgroundColor: 'var(--brand-accent)' }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="interactive-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Seats
            </CardTitle>
            <Users className="h-4 w-4 text-brand-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">
              {stats.activeSeats}{' '}
              <span className="text-sm font-normal text-muted-foreground">
                / {stats.seatsLimit}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {stats.pendingInvitations} pending invitation(s)
            </p>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${stats.seatPct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="interactive-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              P95 Latency & SLA
            </CardTitle>
            <Server className="h-4 w-4 text-brand-accent" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums">
                {stats.p95LatencyMs} ms
              </span>
              <Badge variant="success" className="text-[10px]">
                {stats.uptimePct}% SLA
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {stats.activeDeployments} isolated service workers running
            </p>
          </CardContent>
        </Card>

        <Card className="interactive-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Credentials & Billing
            </CardTitle>
            <KeyRound className="h-4 w-4 text-brand-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">
              {formatCurrency(stats.monthlySpendUsd)}
              <span className="text-xs font-normal text-muted-foreground">/mo</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {stats.activeApiKeys} active scoped API key{stats.activeApiKeys === 1 ? '' : 's'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Analytics + Security Activity Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ApiUsageChart
            title="Tenant API Traffic (7 Days)"
            description={`Scoped strictly to ${tenant.slug} gateways · rolling 7-day mock telemetry`}
            series={series}
          />
        </div>

        {/* Active RBAC Summary + Isolated Audit Feed */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Active Session & Audit Trail</CardTitle>
                <CardDescription>
                  Tenant-isolated events for {tenant.name}
                </CardDescription>
              </div>
              <ShieldCheck className="h-4 w-4 text-brand-accent" />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-brand border border-border bg-muted/40 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Effective Role</span>
                <Badge variant="brand">{effectiveRole?.name}</Badge>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Holding <strong className="text-foreground">{effectivePermissions.length}</strong>{' '}
                granular permissions on tenant{' '}
                <code className="font-mono text-[11px] text-foreground">{tenant.id}</code>.
              </p>
            </div>

            {auditLogs.length === 0 ? (
              <EmptyState
                title="No audit events yet"
                description="Administrative and RBAC actions for this workspace will appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {auditLogs.slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 rounded-brand border border-border px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono text-xs font-medium text-foreground">
                          {log.action}
                        </code>
                        <Badge
                          variant={log.outcome === 'allowed' ? 'success' : 'destructive'}
                          className="px-1.5 py-0 text-[10px]"
                        >
                          {log.outcome}
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {log.actorEmail} · {log.resource}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {can('audit:read') && (
              <Link
                to="/app/security"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-accent hover:underline"
              >
                Inspect full isolation & audit ledger
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Active Workspace Users Overview */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-brand-accent" />
              Active Workspace Users ({activeMembersList.length})
            </CardTitle>
            <CardDescription>
              Live seat roster scoped exclusively to {tenant.name}.
            </CardDescription>
          </div>
          {can('users:read') && (
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/users">
                Manage Users
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {activeMembersList.length === 0 ? (
            <EmptyState
              title="No active members"
              description="Invite or reactivate users in Users & Invites."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activeMembersList.slice(0, 4).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-brand border border-border bg-muted/20 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{m.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Active {formatRelativeTime(m.lastActiveAt)}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {roleNameById(m.roleId)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
