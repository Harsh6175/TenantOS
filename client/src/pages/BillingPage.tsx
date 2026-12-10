import React, { useState } from 'react';
import { Ban, Check, Copy, CreditCard, Download, KeyRound, Plus, Zap } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { formatCurrency, formatNumber, formatRelativeTime } from '@/lib/utils';
import { saasService } from '@/services/saasService';
import { ApiKeyRecord, InvoiceRecord, Permission, PlanTier } from '@/types/saas';
import { ApiUsageChart } from '@/components/shared/ApiUsageChart';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PLANS: Array<{
  id: PlanTier;
  name: string;
  price: number;
  seats: number;
  quota: number;
  summary: string;
}> = [
  {
    id: 'starter',
    name: 'Starter',
    price: 99,
    seats: 10,
    quota: 50000,
    summary: 'Core isolation, system roles & 50k monthly API calls.',
  },
  {
    id: 'growth',
    name: 'Growth',
    price: 390,
    seats: 25,
    quota: 100000,
    summary: 'Custom white-labeling, custom RBAC & 100k API calls.',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 1290,
    seats: 50,
    quota: 250000,
    summary: 'Dedicated SLA, audit exports, custom domains & 250k API calls.',
  },
];

const API_KEY_SCOPES: Permission[] = [
  'dashboard:view',
  'dashboard:export',
  'billing:read',
  'audit:read',
  'users:read',
];

export function BillingPage() {
  const { session } = useAuth();
  const { snapshot, refreshSnapshot, changePlan } = useTenant();
  const { can } = useRBAC();

  const [keyOpen, setKeyOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<Permission[]>(['dashboard:view']);
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [pendingPlan, setPendingPlan] = useState<(typeof PLANS)[number] | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyRecord | null>(null);
  const [mutating, setMutating] = useState(false);
  const [feedback, setFeedback] = useState<StatusBanner | null>(null);

  if (!snapshot || !session) return null;

  const { tenant, invoices, apiKeys, members } = snapshot;
  const quotaPct = Math.min(100, Math.round((tenant.apiCallsUsed / tenant.apiQuotaMonthly) * 100));
  const seatPct = Math.min(100, Math.round((members.length / tenant.seatsLimit) * 100));

  const confirmPlanChange = async () => {
    if (!pendingPlan) return;
    setMutating(true);
    setFeedback({ type: 'loading', text: `Updating subscription to ${pendingPlan.name}...` });
    try {
      await changePlan(pendingPlan.id);
      setFeedback({
        type: 'ok',
        text: `Subscription plan updated to ${pendingPlan.name} (${formatNumber(pendingPlan.quota)} API calls/mo, ${pendingPlan.seats} seats).`,
      });
      setPendingPlan(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to change plan',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setMutating(true);
    setFeedback(null);
    try {
      const res = await saasService.createApiKey(session, keyName, selectedScopes);
      setRawKey(res.rawKey);
      setKeyName('');
      await refreshSnapshot();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to issue API key',
      });
    } finally {
      setMutating(false);
    }
  };

  const confirmRevokeKey = async () => {
    if (!revokeTarget) return;
    setMutating(true);
    setFeedback(null);
    try {
      await saasService.revokeApiKey(session, revokeTarget.id);
      await refreshSnapshot();
      setFeedback({ type: 'ok', text: `Revoked API key "${revokeTarget.name}".` });
      setRevokeTarget(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to revoke key',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleDownloadInvoice = (inv: InvoiceRecord) => {
    const receipt = {
      invoiceId: inv.id,
      tenantId: tenant.id,
      tenantName: tenant.name,
      plan: tenant.plan,
      period: inv.period,
      amountUsd: inv.amountUsd,
      status: inv.status,
      issuedAt: inv.issuedAt,
    };
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${inv.id.toLowerCase()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: 'ok', text: `Downloaded invoice ${inv.id}.` });
  };

  const copyRawKey = () => {
    if (!rawKey) return;
    void navigator.clipboard.writeText(rawKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing & API Usage</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor tenant plan quotas, analyze API traffic, upgrade subscription tiers, and manage
          scoped SHA-256 API keys.
        </p>
      </div>

      <StatusAlert status={feedback} onDismiss={() => setFeedback(null)} />

      {/* Quota Summary */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Zap className="h-4 w-4 text-brand-accent" />
              API Quota Metering ({tenant.slug})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums">
                {formatNumber(tenant.apiCallsUsed)}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                Limit: {formatNumber(tenant.apiQuotaMonthly)} / mo ({quotaPct}%)
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${quotaPct}%`, backgroundColor: 'var(--brand-accent)' }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <CreditCard className="h-4 w-4 text-brand-accent" />
              Current Plan & Seat Utilization
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-semibold uppercase">{tenant.plan}</span>
                <Badge variant="success">{formatCurrency(tenant.monthlySpendUsd)}/mo</Badge>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums">
                {members.length} / {tenant.seatsLimit} seats ({seatPct}%)
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${seatPct}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* API Usage Chart */}
      <ApiUsageChart
        title="API Consumption & Error Telemetry"
        description={`Daily request and error breakdown billed to ${tenant.name}`}
        series={tenant.usageSeries}
      />

      {/* Plan Tiers */}
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const isCurrent = tenant.plan === plan.id;
          return (
            <Card
              key={plan.id}
              className={isCurrent ? 'border-brand-accent ring-1 ring-brand-accent/30' : ''}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  {isCurrent && <Badge variant="brand">Current Plan</Badge>}
                </div>
                <CardDescription>{plan.summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-2xl font-semibold tabular-nums">
                  {formatCurrency(plan.price)}
                  <span className="text-xs font-normal text-muted-foreground">/month</span>
                </div>
                <ul className="space-y-1 text-xs text-muted-foreground">
                  <li>Up to {plan.seats} workspace seats</li>
                  <li>{formatNumber(plan.quota)} monthly API requests</li>
                </ul>
                {can('billing:manage') && (
                  <Button
                    variant={isCurrent ? 'outline' : 'default'}
                    size="sm"
                    className="w-full"
                    disabled={isCurrent || mutating}
                    onClick={() => setPendingPlan(plan)}
                  >
                    {isCurrent ? 'Active Tier' : `Switch to ${plan.name}`}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Scoped API Keys Vault */}
      {can('api_keys:read') && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-brand-accent" />
                Tenant-Scoped API Keys
              </CardTitle>
              <CardDescription>
                Keys are displayed once at creation and stored as SHA-256 hashes bound to{' '}
                <code className="font-mono text-xs">{tenant.id}</code>.
              </CardDescription>
            </div>

            {can('api_keys:create') && (
              <Dialog
                open={keyOpen}
                onOpenChange={(open) => {
                  setKeyOpen(open);
                  if (!open) {
                    setRawKey(null);
                    setCopiedKey(false);
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4" />
                    Issue API Key
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Issue Tenant API Key</DialogTitle>
                    <DialogDescription>
                      Select least-privilege scopes for this integration credential.
                    </DialogDescription>
                  </DialogHeader>

                  {!rawKey ? (
                    <form onSubmit={handleCreateKey} className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="key-name">Credential Name</Label>
                        <Input
                          id="key-name"
                          required
                          value={keyName}
                          onChange={(e) => setKeyName(e.target.value)}
                          placeholder="e.g. Data Warehouse Sync"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Allowed Scopes</Label>
                        <div className="space-y-1.5 rounded-brand border border-border p-3">
                          {API_KEY_SCOPES.map((scope) => (
                            <label
                              key={scope}
                              className="flex cursor-pointer items-center justify-between py-1"
                            >
                              <code className="font-mono text-xs">{scope}</code>
                              <Switch
                                checked={selectedScopes.includes(scope)}
                                onCheckedChange={(val) =>
                                  setSelectedScopes((prev) =>
                                    val ? [...prev, scope] : prev.filter((s) => s !== scope)
                                  )
                                }
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                      <DialogFooter>
                        <Button type="submit" disabled={mutating}>
                          {mutating ? 'Issuing...' : 'Generate Scoped Key'}
                        </Button>
                      </DialogFooter>
                    </form>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-brand border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        Store this secret securely now — it cannot be retrieved again after closing.
                      </div>
                      <div className="flex items-center gap-2">
                        <Input readOnly className="font-mono text-xs" value={rawKey} />
                        <Button type="button" variant="outline" size="icon" onClick={copyRawKey}>
                          {copiedKey ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      <DialogFooter>
                        <Button variant="outline" onClick={() => setKeyOpen(false)}>
                          Done
                        </Button>
                      </DialogFooter>
                    </div>
                  )}
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>

          {apiKeys.length === 0 ? (
            <EmptyState
              title="No API keys issued"
              description="Issue a scoped API key to integrate external pipelines with this tenant."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Prefix</TableHead>
                  <TableHead>Scopes</TableHead>
                  <TableHead>Last Used</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell>
                      <p className="font-medium">{k.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Created by {k.createdByEmail}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{k.prefix}••••</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {k.scopes.map((s) => (
                          <code
                            key={s}
                            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]"
                          >
                            {s}
                          </code>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {k.lastUsedAt ? formatRelativeTime(k.lastUsedAt) : 'Never'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={k.revokedAt ? 'destructive' : 'success'}>
                        {k.revokedAt ? 'Revoked' : 'Active'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {!k.revokedAt && can('api_keys:revoke') && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={mutating}
                          className="text-xs text-red-600 hover:text-red-700"
                          onClick={() => setRevokeTarget(k)}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {/* Invoice History */}
      <Card>
        <CardHeader>
          <CardTitle>Invoice History</CardTitle>
          <CardDescription>Tenant-scoped billing statements for {tenant.name}.</CardDescription>
        </CardHeader>
        {invoices.length === 0 ? (
          <EmptyState
            title="No invoices issued yet"
            description="Monthly billing statements will appear here once your first billing cycle closes."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice ID</TableHead>
                <TableHead>Billing Period</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead className="text-right">Receipt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono text-xs font-medium">{inv.id}</TableCell>
                  <TableCell>{inv.period}</TableCell>
                  <TableCell className="tabular-nums font-medium">
                    {formatCurrency(inv.amountUsd)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={inv.status === 'paid' ? 'success' : 'warning'}>
                      {inv.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(inv.issuedAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs"
                      onClick={() => handleDownloadInvoice(inv)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Plan Upgrade / Change Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingPlan)}
        onOpenChange={(open) => {
          if (!open) setPendingPlan(null);
        }}
        variant="default"
        title={`Switch ${tenant.name} to ${pendingPlan?.name}?`}
        description={
          pendingPlan
            ? `Your monthly subscription will update from ${formatCurrency(
                tenant.monthlySpendUsd
              )}/mo to ${formatCurrency(pendingPlan.price)}/mo with ${
                pendingPlan.seats
              } seats and ${formatNumber(pendingPlan.quota)} monthly API requests.`
            : ''
        }
        confirmLabel={`Confirm ${pendingPlan?.name || ''} Plan`}
        loading={mutating}
        onConfirm={confirmPlanChange}
      />

      {/* Revoke API Key Confirmation */}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title={`Revoke API Key "${revokeTarget?.name}"?`}
        description={`Any service authenticating with prefix ${revokeTarget?.prefix} will immediately receive HTTP 401 Unauthorized.`}
        confirmLabel="Revoke Key"
        loading={mutating}
        onConfirm={confirmRevokeKey}
      />
    </div>
  );
}
