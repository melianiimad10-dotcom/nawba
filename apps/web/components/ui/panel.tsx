import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Panel({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn('ui-panel', className)} {...props}>
      {children}
    </section>
  );
}

export interface PanelHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PanelHeader({
  title,
  description,
  actions,
  className,
}: PanelHeaderProps) {
  return (
    <div className={cn('ui-panel-header', className)}>
      <div>
        <h2>{title}</h2>
        {description ? (
          <p className="ui-panel-description">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="ui-panel-actions">{actions}</div>
      ) : null}
    </div>
  );
}

export function PanelBody({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('ui-panel-body', className)} {...props}>
      {children}
    </div>
  );
}

export function PanelFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('ui-panel-footer', className)} {...props}>
      {children}
    </div>
  );
}
