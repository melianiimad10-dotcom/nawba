'use client';

import { Globe2 } from '@/components/icons';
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

  function change(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  }

  return (
    <label
      className={cn(
        'language-switcher',
        variant === 'inline' && 'language-switcher-inline',
      )}
    >
      <span className="sr-only">{messages.language.label}</span>
      {variant === 'inline' ? (
        <Globe2 size={16} aria-hidden="true" />
      ) : null}
      <select
        value={locale}
        onChange={(event) => change(event.target.value as Locale)}
        aria-label={messages.language.label}
      >
        {locales.map((value) => (
          <option key={value} value={value}>
            {localeLabels[value]}
          </option>
        ))}
      </select>
    </label>
  );
}
