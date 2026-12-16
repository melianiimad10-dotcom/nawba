import { cn } from '@/lib/cn';

export function BrandMark({ className }: { className?: string }) {
  return <span className={cn('brand-mark', className)} aria-hidden="true" />;
}

export function BrandWordmark({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span dir="ltr" className={cn('brand-wordmark', className)}>
      {name}
    </span>
  );
}
