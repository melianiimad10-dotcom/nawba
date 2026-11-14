import { cn } from '@/lib/cn';

export type AvatarSize = 'sm' | 'md' | 'lg';

export interface AvatarProps {
  name: string;
  size?: AvatarSize;
  className?: string;
}

export function Avatar({
  name,
  size = 'md',
  className,
}: AvatarProps) {
  const initial =
    Array.from(name.trim())[0]?.toUpperCase() ?? '?';

  return (
    <span
      className={cn('ui-avatar', `ui-avatar-${size}`, className)}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
