import type {
  AnchorHTMLAttributes,
  ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import type { ButtonSize, ButtonVariant } from './button';

export interface ButtonLinkProps
  extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: ReactNode;
  fullWidth?: boolean;
}

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  leadingIcon,
  fullWidth = false,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <a
      className={cn(
        'ui-button',
        `ui-button-${variant}`,
        `ui-button-${size}`,
        fullWidth && 'ui-button-full',
        className,
      )}
      {...props}
    >
      {leadingIcon}
      <span className="ui-button-label">{children}</span>
    </a>
  );
}
