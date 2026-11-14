import type {
  HTMLAttributes,
  TableHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

export function TableWrap({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('ui-table-wrap', className)} {...props}>
      {children}
    </div>
  );
}

export function Table({
  className,
  ...props
}: TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn('ui-table', className)} {...props} />;
}

export function TableToolbar({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('ui-table-toolbar', className)} {...props}>
      {children}
    </div>
  );
}
