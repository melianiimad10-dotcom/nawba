'use client';

import { useEffect, useId, useRef } from 'react';
import styles from './language-switcher.module.css';
import { Check, ChevronDown, Globe2 } from '@/components/icons';
import { cn } from '@/lib/cn';
import { useI18n } from '@/lib/i18n/client';
import {
  LOCALE_COOKIE,
  localeLabels,
  locales,
  type Locale,
} from '@/lib/i18n/locales';

export function LanguageSwitcher({
  variant = 'floating',
}: {
  variant?: 'floating' | 'inline';
}) {
  const { locale, messages } = useI18n();

  return (
    <LanguageSelect
      locale={locale}
      label={messages.language.label}
      variant={variant}
    />
  );
}

// Public pages only need a localized label, not the authenticated app dictionary.
export function LanguageSelect({
  locale,
  label,
  variant = 'floating',
}: {
  locale: Locale;
  label: string;
  variant?: 'floating' | 'inline';
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function position() {
      const menu = panel.current;
      if (!menu?.matches(':popover-open') || !trigger.current) return;
      const rect = trigger.current.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = menu;
      const left = locale === 'ar' ? rect.left : rect.right - width;
      const below = rect.bottom + 8;
      const top =
        below + height > window.innerHeight - 8 ? rect.top - height - 8 : below;
      menu.style.left =
        Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px';
      menu.style.top = Math.max(8, top) + 'px';
    }
    const menu = panel.current;
    function toggle() {
      if (menu?.matches(':popover-open')) {
        position();
        menu
          .querySelector<HTMLButtonElement>('[aria-checked="true"]')
          ?.focus({ preventScroll: true });
      }
    }
    menu?.addEventListener('toggle', toggle);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      menu?.removeEventListener('toggle', toggle);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [locale]);

  function change(next: Locale) {
    panel.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
    if (next === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  }

  return (
    <div
      className={cn(
        'language-switcher',
        styles.wrapper,
        variant === 'inline' && 'language-switcher-inline',
      )}
    >
      <button
        type="button"
        ref={trigger}
        className={styles.trigger}
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={label + ' · ' + localeLabels[locale]}
      >
        <Globe2 size={17} aria-hidden="true" />
        <span lang={locale}>{localeLabels[locale]}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <div
        id={id}
        ref={panel}
        popover="auto"
        role="menu"
        aria-label={label}
        className={styles.menu}
        onBlur={(event) => {
          if (
            event.relatedTarget &&
            !event.currentTarget.contains(event.relatedTarget)
          ) {
            event.currentTarget.hidePopover();
          }
        }}
        onKeyDown={(event) => {
          const items = Array.from(
            event.currentTarget.querySelectorAll('button'),
          );
          const index = items.indexOf(event.target as HTMLButtonElement);
          const keys: Record<string, number> = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index + items.length - 1) % items.length,
            Home: 0,
            End: items.length - 1,
          };
          if (Object.hasOwn(keys, event.key)) {
            event.preventDefault();
            items[keys[event.key]]?.focus();
          }
        }}
      >
        {locales.map((value) => (
          <button
            type="button"
            key={value}
            role="menuitemradio"
            tabIndex={-1}
            aria-checked={value === locale}
            onClick={() => change(value)}
          >
            <span lang={value} dir="auto">
              {localeLabels[value]}
            </span>
            {value === locale && <Check size={17} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
