import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { cn, formatNumber } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export type ApiUsageLevel = 'low' | 'medium' | 'high';
export type ApiUsageStatus = 'Normal' | 'Warning' | 'Limit Reached';

export interface ApiUsageProgressProps {
  used: number;
  quota: number;
  className?: string;
}

export function getApiUsageState(used: number, quota: number) {
  const safeQuota = Math.max(0, quota);
  const safeUsed = Math.max(0, used);
  const rawPercent = safeQuota > 0 ? (safeUsed / safeQuota) * 100 : safeUsed > 0 ? 100 : 0;
  const percent = Math.min(100, Math.round(rawPercent));
  const remaining = Math.max(0, safeQuota - safeUsed);
  const atLimit = safeQuota > 0 && safeUsed >= safeQuota;

  const level: ApiUsageLevel = percent >= 90 ? 'high' : percent >= 60 ? 'medium' : 'low';
  const status: ApiUsageStatus = atLimit ? 'Limit Reached' : level === 'low' ? 'Normal' : 'Warning';

  const barClass =
    atLimit
      ? 'bg-red-600'
      : level === 'high'
      ? 'bg-orange-500'
      : level === 'medium'
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const badgeClass =
    atLimit
      ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300'
      : level === 'high'
      ? 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800/60 dark:bg-orange-950/60 dark:text-orange-300'
      : level === 'medium'
      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300'
      : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300';

  const Icon = atLimit ? ShieldAlert : level === 'low' ? CheckCircle2 : AlertTriangle;

  return { percent, remaining, level, status, barClass, badgeClass, Icon };
}

/**
 * Reusable monthly API quota meter driven by tenant mock data.
 * Usage is snapshot-based, not live API telemetry.
 */
export function ApiUsageProgress({ used, quota, className }: ApiUsageProgressProps) {
  const { percent, remaining, level, status, barClass, badgeClass, Icon } = getApiUsageState(
    used,
    quota
  );

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-2xl font-semibold tabular-nums" data-testid="api-used">
          {formatNumber(used)}
        </span>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            data-usage-status={status}
            data-usage-level={level}
            className={cn('gap-1 px-2 py-0.5 text-[11px] font-semibold', badgeClass)}
          >
            <Icon className="h-3 w-3 shrink-0" />
            {status}
          </Badge>
          <span className="text-xs font-medium text-muted-foreground tabular-nums" data-testid="api-percent">
            {percent}%
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Monthly API quota usage"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% used — ${status}`}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          data-usage-level={level}
          className={cn('h-full rounded-full transition-all duration-300', barClass)}
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-[11px] text-muted-foreground">Consumed</p>
          <p className="font-medium tabular-nums">{formatNumber(used)}</p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">Remaining</p>
          <p className="font-medium tabular-nums" data-testid="api-remaining">
            {formatNumber(remaining)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">Total Quota</p>
          <p className="font-medium tabular-nums" data-testid="api-quota">
            {formatNumber(quota)} / mo
          </p>
        </div>
      </div>
    </div>
  );
}
