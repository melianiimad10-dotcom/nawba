'use client';

import { useRouter } from 'next/navigation';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import type { AuthenticatedUser } from '@nawba/shared';
import { Search, X } from '@/components/icons';
import { NavIcon } from '@/components/nav-icon';
import { cn } from '@/lib/cn';
import { useI18n } from '@/lib/i18n/client';
import type { Locale, Messages } from '@/lib/i18n/types';
import { buildNavItems, type NavItem } from '@/lib/navigation';

function CommandPaletteResults({
  results,
  activeIndex,
  listId,
  title,
  emptyLabel,
  onHover,
  onSelect,
}: {
  results: NavItem[];
  activeIndex: number;
  listId: string;
  title: string;
  emptyLabel: string;
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
}) {
  if (results.length === 0) {
    return <p className="command-palette-empty">{emptyLabel}</p>;
  }
  return (
    <ul
      className="command-palette-list"
      id={listId}
      role="listbox"
      aria-label={title}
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
            onMouseEnter={() => onHover(index)}
            onClick={() => onSelect(index)}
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
  );
}

/** Filters navigation items against the current query. */
function usePaletteResults(
  user: AuthenticatedUser,
  messages: Messages,
  locale: Locale,
  query: string,
) {
  const items = useMemo(
    () => buildNavItems(user, messages.nav, locale),
    [user, messages.nav, locale],
  );
  return useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return items;
    return items.filter((item) =>
      `${item.label} ${item.hint} ${item.href}`.toLowerCase().includes(value),
    );
  }, [items, query]);
}

/** Keeps the native dialog open state, focus, and close events in sync. */
function useDialogEffects(
  dialogRef: RefObject<HTMLDialogElement | null>,
  inputRef: RefObject<HTMLInputElement | null>,
  open: boolean,
  setQuery: (value: string) => void,
  setActiveIndex: (value: number) => void,
  onClose: () => void,
) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', onClose);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', onClose);
    };
  }, [onClose]);
}

/** Handles arrow/enter navigation inside the palette search field. */
function usePaletteKeyboard(
  results: NavItem[],
  activeIndex: number,
  setActiveIndex: (updater: (current: number) => number) => void,
  select: (index: number) => void,
) {
  return (event: ReactKeyboardEvent<HTMLInputElement>) => {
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
  };
}

/** Search field with the close button for the palette dialog. */
function PaletteSearchBar({
  inputRef,
  query,
  onQueryChange,
  onKeyDown,
  onClose,
  listId,
  activeIndex,
  results,
  t,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  onClose: () => void;
  listId: string;
  activeIndex: number;
  results: NavItem[];
  t: Messages['commandPalette'];
}) {
  return (
    <div className="command-palette-search">
      <Search size={18} aria-hidden="true" />
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={t.placeholder}
        aria-label={t.placeholder}
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={
          results[activeIndex] ? `${listId}-${activeIndex}` : undefined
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
  );
}

/** Dialog shell with the search bar, result list, and keyboard hint. */
function PaletteDialogSurface({
  dialogRef,
  inputRef,
  titleId,
  listId,
  t,
  query,
  onQueryChange,
  onKeyDown,
  results,
  activeIndex,
  onHover,
  onSelect,
  onClose,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  titleId: string;
  listId: string;
  t: Messages['commandPalette'];
  query: string;
  onQueryChange: (value: string) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  results: NavItem[];
  activeIndex: number;
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="command-palette-panel">
        <h2 className="sr-only" id={titleId}>
          {t.title}
        </h2>
        <PaletteSearchBar
          inputRef={inputRef}
          query={query}
          onQueryChange={onQueryChange}
          onKeyDown={onKeyDown}
          onClose={onClose}
          listId={listId}
          activeIndex={activeIndex}
          results={results}
          t={t}
        />
        <CommandPaletteResults
          results={results}
          activeIndex={activeIndex}
          listId={listId}
          title={t.title}
          emptyLabel={t.empty}
          onHover={onHover}
          onSelect={onSelect}
        />
        <p className="command-palette-hint">
          <span>{t.hint}</span>
          <kbd>{t.shortcut}</kbd>
        </p>
      </div>
    </dialog>
  );
}

/** Keyboard-accessible navigation command palette triggered via Ctrl/Cmd+K. */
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
  const { messages, locale } = useI18n();
  const t = messages.commandPalette;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const results = usePaletteResults(user, messages, locale, query);

  useDialogEffects(
    dialogRef,
    inputRef,
    open,
    setQuery,
    setActiveIndex,
    onClose,
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function select(index: number) {
    const item = results[index];
    if (!item) return;
    onClose();
    router.push(item.href);
  }

  const onKeyDown = usePaletteKeyboard(
    results,
    activeIndex,
    setActiveIndex,
    select,
  );

  return (
    <PaletteDialogSurface
      dialogRef={dialogRef}
      inputRef={inputRef}
      titleId={titleId}
      listId={listId}
      t={t}
      query={query}
      onQueryChange={setQuery}
      onKeyDown={onKeyDown}
      results={results}
      activeIndex={activeIndex}
      onHover={setActiveIndex}
      onSelect={select}
      onClose={onClose}
    />
  );
}
