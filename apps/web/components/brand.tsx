import { cn } from '@/lib/cn';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('brand-mark', className)} aria-hidden="true">
      W
    </span>
  );
}

export function BrandWordmark({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? name;
  const rest = parts.slice(1).join(' ');

  return (
    <span className={cn('brand-wordmark', className)}>
      <span className="brand-wordmark-main">{first}</span>
      {rest ? (
        <>
          <span className="brand-wordmark-slash" aria-hidden="true">
            /
          </span>
          <span className="brand-wordmark-os">{rest}</span>
        </>
      ) : null}
    </span>
  );
}
