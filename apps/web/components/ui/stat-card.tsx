import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type StatTone =
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral';
export type StatTrendDirection = 'up' | 'down' | 'flat';

export interface StatTrend {
  direction: StatTrendDirection;
  label: ReactNode;
}

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  trend?: StatTrend;
  tone?: StatTone;
  icon?: ReactNode;
  className?: string;
}

export function StatCard({
  label,
  value,
  hint,
  trend,
  tone = 'neutral',
  icon,
  className,
}: StatCardProps) {
  return (
    <article
      className={cn('ui-stat-card', `ui-stat-${tone}`, className)}
    >
      <div className="ui-stat-top">
        <div>
          <p className="ui-stat-label">{label}</p>
          <p className="ui-stat-value">{value}</p>
        </div>
        {icon ? (
          <span className="ui-stat-icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>
      {trend || hint ? (
        <div className="ui-stat-foot">
          {trend ? (
            <span
              className={cn(
                'ui-stat-trend',
                `is-${trend.direction}`,
              )}
            >
              {trend.label}
            </span>
          ) : null}
          {hint ? (
            <span className="ui-stat-hint">{hint}</span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
