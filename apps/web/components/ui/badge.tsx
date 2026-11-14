import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone =
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral';
export type BadgeVariant = 'soft' | 'solid';

export interface BadgeProps {
  tone?: BadgeTone;
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({
  tone = 'neutral',
  variant = 'soft',
  dot = false,
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'ui-badge',
        `ui-badge-${variant}`,
        `ui-badge-${tone}`,
        className,
      )}
    >
      {dot ? (
        <span className="ui-badge-dot" aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}
