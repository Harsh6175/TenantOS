import { useState } from 'react';
import { formatNumber } from '@/lib/utils';
import { DailyApiUsage } from '@/types/saas';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface ApiUsageChartProps {
  title: string;
  description: string;
  series: DailyApiUsage[];
  totalLabel?: string;
}

export function ApiUsageChart({
  title,
  description,
  series,
  totalLabel,
}: ApiUsageChartProps) {
  const [metric, setMetric] = useState<'requests' | 'errors'>('requests');
  const [hoveredDay, setHoveredDay] = useState<DailyApiUsage | null>(null);

  const maxVal = Math.max(
    ...series.map((d) => (metric === 'requests' ? d.requests : d.errors)),
    1
  );
  const totalRequests = series.reduce((sum, d) => sum + d.requests, 0);
  const totalErrors = series.reduce((sum, d) => sum + d.errors, 0);
  const errorRatePct = totalRequests > 0 ? ((totalErrors / totalRequests) * 100).toFixed(2) : '0.00';

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-brand border border-border bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMetric('requests')}
                className={`rounded-sm px-2.5 py-1 font-medium transition-colors ${
                  metric === 'requests'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Requests
              </button>
              <button
                type="button"
                onClick={() => setMetric('errors')}
                className={`rounded-sm px-2.5 py-1 font-medium transition-colors ${
                  metric === 'errors'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Errors
              </button>
            </div>
            <Badge variant="outline" className="font-mono text-xs tabular-nums">
              {totalLabel ||
                (metric === 'requests'
                  ? `Total: ${formatNumber(totalRequests)} req`
                  : `${formatNumber(totalErrors)} err (${errorRatePct}%)`)}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {series.length === 0 ? (
          <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
            No API telemetry recorded for this period.
          </div>
        ) : (
          <>
            <div className="mb-2 flex min-h-[20px] items-center justify-between text-xs text-muted-foreground">
              {hoveredDay ? (
                <span className="font-mono text-foreground">
                  {hoveredDay.day}: {formatNumber(hoveredDay.requests)} requests ·{' '}
                  {formatNumber(hoveredDay.errors)} errors
                </span>
              ) : (
                <span>Hover a bar to inspect daily request and error volume</span>
              )}
              <span className="font-mono text-[11px]">Error rate: {errorRatePct}%</span>
            </div>
            <div className="flex h-52 items-end justify-between gap-2 pt-2">
              {series.map((point) => {
                const value = metric === 'requests' ? point.requests : point.errors;
                const heightPct = Math.max(8, Math.round((value / maxVal) * 100));
                return (
                  <button
                    key={point.day}
                    type="button"
                    onMouseEnter={() => setHoveredDay(point)}
                    onMouseLeave={() => setHoveredDay(null)}
                    onFocus={() => setHoveredDay(point)}
                    className="group flex flex-1 flex-col items-center gap-2 text-left focus:outline-none"
                  >
                    <div className="relative flex h-40 w-full items-end justify-center rounded-sm bg-muted/40 p-1 transition-colors group-hover:bg-muted/70">
                      <div
                        className="w-full max-w-[38px] rounded-t-sm transition-all duration-200"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor:
                            metric === 'requests' ? 'var(--brand-accent)' : '#DC2626',
                        }}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-medium text-foreground">{point.day}</p>
                      <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                        {metric === 'requests'
                          ? `${(point.requests / 1000).toFixed(1)}k`
                          : point.errors}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
