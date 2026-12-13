import { DailyApiUsage, Tenant, TenantSnapshot } from '@/types/saas';

export interface DashboardMockData {
  generatedAt: string;
  series: DailyApiUsage[];
  totals: {
    requests: number;
    errors: number;
    errorRatePct: number;
    avgDailyRequests: number;
    peakDay: string;
  };
  stats: {
    monthlyApiCalls: number;
    monthlyQuota: number;
    quotaPct: number;
    activeSeats: number;
    seatsLimit: number;
    seatPct: number;
    pendingInvitations: number;
    suspendedSeats: number;
    p95LatencyMs: number;
    uptimePct: number;
    activeDeployments: number;
    monthlySpendUsd: number;
    activeApiKeys: number;
  };
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Stable, dependency-free hash used to keep mock telemetry deterministic per tenant/day. */
function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildUsageSeries(tenant: Tenant, refreshTick: number, days = 7): DailyApiUsage[] {
  const baseline =
    tenant.usageSeries.length > 0
      ? tenant.usageSeries.reduce((sum, point) => sum + point.requests, 0) /
        tenant.usageSeries.length
      : tenant.apiQuotaMonthly / 30;
  const baselineErrors =
    tenant.usageSeries.length > 0
      ? tenant.usageSeries.reduce((sum, point) => sum + point.errors, 0) /
        tenant.usageSeries.length
      : 10;

  const today = new Date();
  const drift = 1 + ((refreshTick % 7) - 3) * 0.004;

  return Array.from({ length: days }, (_, index) => {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (days - 1 - index)
    );
    const dateKey = date.toISOString().slice(0, 10);
    const seed = hashString(`${tenant.id}:${dateKey}`);
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const volumeNoise = 0.86 + ((seed % 1000) / 1000) * 0.28;
    const requests = Math.max(
      100,
      Math.round(baseline * volumeNoise * (isWeekend ? 0.74 : 1) * drift)
    );

    const errorNoise = (((seed >>> 8) % 1000) / 1000 - 0.5) * 0.35;
    const errors = Math.max(
      0,
      Math.round(baselineErrors * (1 + errorNoise) * (isWeekend ? 0.8 : 1))
    );

    return {
      day: `${DAY_LABELS[date.getDay()]} ${date.getDate()}`,
      requests,
      errors,
    };
  });
}

/**
 * Builds the Overview dashboard's demo telemetry from tenant/member data.
 * The rolling 7-day window follows today's date and varies slightly on refresh.
 */
export function buildDashboardMockData(
  snapshot: TenantSnapshot,
  refreshTick = 0
): DashboardMockData {
  const { tenant, members, apiKeys, invitations } = snapshot;
  const series = buildUsageSeries(tenant, refreshTick);
  const activeSeats = members.filter((member) => member.status === 'active').length;
  const suspendedSeats = members.length - activeSeats;
  const totalRequests = series.reduce((sum, point) => sum + point.requests, 0);
  const totalErrors = series.reduce((sum, point) => sum + point.errors, 0);
  const peakDay = series.reduce(
    (peak, point) => (point.requests > peak.requests ? point : peak),
    series[0]
  ).day;

  return {
    generatedAt: new Date().toISOString(),
    series,
    totals: {
      requests: totalRequests,
      errors: totalErrors,
      errorRatePct:
        totalRequests > 0 ? Number(((totalErrors / totalRequests) * 100).toFixed(2)) : 0,
      avgDailyRequests: Math.round(totalRequests / Math.max(series.length, 1)),
      peakDay,
    },
    stats: {
      monthlyApiCalls: tenant.apiCallsUsed,
      monthlyQuota: tenant.apiQuotaMonthly,
      quotaPct: Math.min(
        100,
        Math.round((tenant.apiCallsUsed / tenant.apiQuotaMonthly) * 100)
      ),
      activeSeats,
      seatsLimit: tenant.seatsLimit,
      seatPct: Math.min(100, Math.round((activeSeats / tenant.seatsLimit) * 100)),
      pendingInvitations: invitations.filter((invite) => invite.status === 'pending').length,
      suspendedSeats,
      p95LatencyMs: tenant.p95LatencyMs,
      uptimePct: tenant.uptimePct,
      activeDeployments: tenant.activeDeployments,
      monthlySpendUsd: tenant.monthlySpendUsd,
      activeApiKeys: apiKeys.filter((key) => !key.revokedAt).length,
    },
  };
}
