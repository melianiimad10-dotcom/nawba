'use client';

import { useRouter } from 'next/navigation';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { AuthenticatedUser } from '@workforce/shared';
import { Search, X } from '@/components/icons';
import { NavIcon } from '@/components/nav-icon';
import { cn } from '@/lib/cn';
import { useI18n } from '@/lib/i18n/client';
import { buildNavItems } from '@/lib/navigation';

export function CommandPalette({
  user,
  open,
  onClose,
}: {
  user: AuthenticatedUser;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.commandPalette;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo(
    () => buildNavItems(user, messages.nav),
    [user, messages.nav],
  );

  const results = useMemo(() => {
    const value = query.trim().toLowerCase();

    if (!value) {
      return items;
    }

    return items.filter((item) =>
      `${item.label} ${item.hint} ${item.href}`
        .toLowerCase()
        .includes(value),
    );
  }, [items, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    setQuery('');
    setActiveIndex(0);
    const frame = window.requestAnimationFrame(() =>
      inputRef.current?.focus(),
    );

    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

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

  function select(index: number) {
    const item = results[index];
    if (!item) return;

    onClose();
    router.push(item.href);
  }

  function onKeyDown(
    event: ReactKeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) =>
        Math.min(current + 1, Math.max(results.length - 1, 0)),
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      select(activeIndex);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="command-palette-panel">
        <h2 className="sr-only" id={titleId}>
          {t.title}
        </h2>

        <div className="command-palette-search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={
              results[activeIndex]
                ? `${listId}-${activeIndex}`
                : undefined
            }
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="command-palette-close"
            onClick={onClose}
            aria-label={t.close}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {results.length === 0 ? (
          <p className="command-palette-empty">{t.empty}</p>
        ) : (
          <ul
            className="command-palette-list"
            id={listId}
            role="listbox"
            aria-label={t.title}
          >
            {results.map((item, index) => (
              <li key={item.href} role="presentation">
                <button
                  type="button"
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={cn(
                    'command-palette-item',
                    index === activeIndex && 'is-active',
                  )}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => select(index)}
                >
                  <NavIcon name={item.icon} size={18} />
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="command-palette-hint">
          <span>{t.hint}</span>
          <kbd>{t.shortcut}</kbd>
        </p>
      </div>
    </dialog>
  );
}
