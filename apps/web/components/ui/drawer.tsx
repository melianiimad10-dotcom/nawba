'use client';

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

type DrawerRef = { current: HTMLDialogElement | null };

/** Keeps the native dialog open state in sync with the prop. */
function useDialogOpen(dialogRef: DrawerRef, open: boolean) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);
}

/** Locks page scrolling while the drawer is open. */
function useScrollLock(open: boolean) {
  useEffect(() => {
    if (!open) return;

    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, [open]);
}

/** Closes the drawer on cancel and native close events. */
function useDialogCloseEvents(dialogRef: DrawerRef, onClose: () => void) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    const handleClose = () => onClose();

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
    };
  }, [onClose]);
}

/** Drawer title, description, and close button row. */
function DrawerHeader({
  title,
  description,
  titleId,
  onClose,
  closeLabel,
}: {
  title: ReactNode;
  description?: ReactNode;
  titleId: string;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div className="ui-drawer-header">
      <div>
        <h2 className="ui-drawer-title" id={titleId}>
          {title}
        </h2>
        {description ? (
          <p className="ui-drawer-description">{description}</p>
        ) : null}
      </div>
      <button
        type="button"
        className="ui-icon-button"
        onClick={onClose}
        aria-label={closeLabel}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  closeLabel,
  children,
  footer,
  className,
}: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useDialogOpen(dialogRef, open);
  useScrollLock(open);
  useDialogCloseEvents(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      className={cn('ui-drawer', className)}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="ui-drawer-panel">
        <DrawerHeader
          title={title}
          description={description}
          titleId={titleId}
          onClose={onClose}
          closeLabel={closeLabel}
        />
        <div className="ui-drawer-body">{children}</div>
        {footer ? (
          <div className="ui-drawer-footer">{footer}</div>
        ) : null}
      </div>
    </dialog>
  );
}
