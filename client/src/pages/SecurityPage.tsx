import { useEffect, useState } from 'react';
import { Download, Lock, Search, ShieldAlert, ShieldCheck, Terminal } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { formatRelativeTime } from '@/lib/utils';
import { saasService } from '@/services/saasService';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const DEFAULT_PROBE_TARGETS = [
  { id: 'ten_acme', name: 'Acme Cloud Corp', slug: 'acme-cloud' },
  { id: 'ten_northstar', name: 'Northstar Logistics', slug: 'northstar' },
  { id: 'ten_meridian', name: 'Meridian BioLabs', slug: 'meridian' },
];

interface ProbeRun {
  id: string;
  targetTenantId: string;
  blocked: boolean;
  reason: string;
  timestamp: string;
}

export function SecurityPage() {
  const { session } = useAuth();
  const { snapshot, refreshSnapshot } = useTenant();
  const { can } = useRBAC();

  const [probeTargets, setProbeTargets] = useState(DEFAULT_PROBE_TARGETS);
  const [probeTarget, setProbeTarget] = useState('ten_northstar');
  const [probeHistory, setProbeHistory] = useState<ProbeRun[]>([]);
  const [probing, setProbing] = useState(false);

  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'allowed' | 'denied'>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [exportStatus, setExportStatus] = useState<StatusBanner | null>(null);

  useEffect(() => {
    let cancelled = false;
    saasService
      .listPublicTenants()
      .then((list) => {
        if (!cancelled && list.length > 0) {
          setProbeTargets(list);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [snapshot?.tenant.id]);

  if (!session || !snapshot) return null;

  const { auditLogs, tenant } = snapshot;

  const filteredLogs = auditLogs.filter((l) => {
    const matchesOutcome = outcomeFilter === 'all' || l.outcome === outcomeFilter;
    const q = auditSearch.toLowerCase();
    const matchesSearch =
      !q ||
      l.actorEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.resource.toLowerCase().includes(q) ||
      l.detail.toLowerCase().includes(q);
    return matchesOutcome && matchesSearch;
  });

  const runProbe = async () => {
    setProbing(true);
    try {
      const res = await saasService.simulateIsolationProbe(session, probeTarget);
      setProbeHistory((prev) => [
        {
          id: `probe_${Date.now()}`,
          targetTenantId: probeTarget,
          blocked: res.blocked,
          reason: res.reason,
          timestamp: new Date().toISOString(),
        },
        ...prev.slice(0, 4),
      ]);
      await refreshSnapshot();
    } catch (err) {
      setProbeHistory((prev) => [
        {
          id: `probe_${Date.now()}`,
          targetTenantId: probeTarget,
          blocked: true,
          reason: err instanceof Error ? err.message : 'Probe blocked',
          timestamp: new Date().toISOString(),
        },
        ...prev.slice(0, 4),
      ]);
    } finally {
      setProbing(false);
    }
  };

  const handleExportAudit = async (format: 'json' | 'csv') => {
    try {
      const data = await saasService.exportAuditLogs(session);
      let content = '';
      let mime = 'application/json';
      if (format === 'json') {
        content = JSON.stringify(data, null, 2);
      } else {
        mime = 'text/csv;charset=utf-8';
        const header = 'id,tenantId,actorEmail,actorRole,action,resource,outcome,ipAddress,detail,createdAt';
        const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
        const rows = data.logs.map((l) =>
          [
            l.id,
            l.tenantId,
            l.actorEmail,
            l.actorRole,
            l.action,
            l.resource,
            l.outcome,
            l.ipAddress,
            l.detail,
            l.createdAt,
          ]
            .map(escapeCsv)
            .join(',')
        );
        content = [header, ...rows].join('\n');
      }

      const fileName = `${tenant.slug}-audit-logs.${format}`;
      const blob = new Blob([content], { type: mime });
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
        text: `Exported ${data.logs.length} tenant-isolated audit events to ${fileName}.`,
      });
    } catch (err) {
      setExportStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to export audit logs',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Tenant Data Isolation & Audit Ledger
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect live JWT claims, test cross-tenant IDOR protection, and review immutable tenant
          security events.
        </p>
      </div>

      <StatusAlert status={exportStatus} onDismiss={() => setExportStatus(null)} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* JWT Claims Inspector */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-brand-accent" />
              Active Scoped JWT Claims
            </CardTitle>
            <CardDescription>
              Server middleware derives <code className="font-mono text-xs">req.tenantId</code>{' '}
              strictly from these signed claims.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <pre className="overflow-x-auto rounded-brand border border-border bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {JSON.stringify(session.claims, null, 2)}
            </pre>
            <div className="rounded-brand border border-border bg-muted/40 p-3">
              <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                Bearer Access Token (Truncated)
              </p>
              <p className="truncate font-mono text-[11px] text-foreground">
                {session.accessToken}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Cross-Tenant Isolation Probe */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-brand-accent" />
              Cross-Tenant IDOR Isolation Probe
            </CardTitle>
            <CardDescription>
              Test querying either your active tenant (allowed) or a foreign tenant (denied).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={probeTarget} onValueChange={setProbeTarget}>
                <SelectTrigger className="font-mono text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {probeTargets.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.id} ({t.name}){' '}
                      {t.id === tenant.id ? '— Current (Allowed)' : '— Foreign (Denied)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="default"
                disabled={!can('security:inspect') || probing}
                onClick={() => void runProbe()}
                className="shrink-0"
              >
                {probing ? 'Testing...' : 'Run Isolation Test'}
              </Button>
            </div>

            {!can('security:inspect') && (
              <p className="text-xs text-muted-foreground">
                Requires <code className="font-mono">security:inspect</code> permission to execute
                live isolation probes.
              </p>
            )}

            {probeHistory.length === 0 ? (
              <div className="rounded-brand border border-dashed border-border bg-muted/30 p-4 text-xs text-muted-foreground">
                Select a target tenant above and click <strong>Run Isolation Test</strong> to
                observe allowed vs. denied enforcement results.
              </div>
            ) : (
              <div className="space-y-2.5">
                {probeHistory.map((run) => (
                  <div
                    key={run.id}
                    className={`rounded-brand border p-3.5 text-xs leading-relaxed ${
                      run.blocked
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold">
                        {run.blocked ? (
                          <>
                            <ShieldAlert className="h-4 w-4 text-red-600" />
                            DENIED · Cross-Tenant Access Blocked
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                            ALLOWED · Same-Tenant Query Permitted
                          </>
                        )}
                      </span>
                      <Badge variant={run.blocked ? 'destructive' : 'success'}>
                        {run.blocked ? '403 Forbidden' : '200 OK'}
                      </Badge>
                    </div>
                    <p className="font-mono text-[11px]">{run.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Audit Log Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Tenant Audit Log ({filteredLogs.length})</CardTitle>
            <CardDescription>
              Partitioned strictly to <code className="font-mono text-xs">{tenant.id}</code>.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search actor, action, resource..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Select
              value={outcomeFilter}
              onValueChange={(v) => setOutcomeFilter(v as 'all' | 'allowed' | 'denied')}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Outcomes</SelectItem>
                <SelectItem value="allowed">Allowed Only</SelectItem>
                <SelectItem value="denied">Denied / Blocked</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void handleExportAudit('json')}
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void handleExportAudit('csv')}
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
          </div>
        </CardHeader>

        {filteredLogs.length === 0 ? (
          <EmptyState
            title="No matching audit events"
            description="Adjust the outcome filter or clear the search input to view all tenant security events."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setAuditSearch('');
                  setOutcomeFilter('all');
                }}
              >
                Clear Audit Filters
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Resource</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead>Detail</TableHead>
                <TableHead className="text-right">Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="font-mono text-xs font-medium">{log.action}</TableCell>
                  <TableCell>
                    <p className="text-xs font-medium">{log.actorEmail}</p>
                    <p className="text-[11px] text-muted-foreground">{log.actorRole}</p>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {log.resource}
                  </TableCell>
                  <TableCell>
                    <Badge variant={log.outcome === 'allowed' ? 'success' : 'destructive'}>
                      {log.outcome}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {log.detail}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {formatRelativeTime(log.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
