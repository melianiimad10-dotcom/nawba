import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type IconChipTone =
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral';

export interface IconChipProps {
  tone?: IconChipTone;
  className?: string;
  children: ReactNode;
}

export function IconChip({
  tone = 'brand',
  className,
  children,
}: IconChipProps) {
  return (
    <span
      className={cn(
        'ui-icon-chip',
        `ui-icon-chip-${tone}`,
        className,
      )}
    >
      {children}
    </span>
  );
}
