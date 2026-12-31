import type { Locale } from '@/lib/i18n/types';

/** Rota dates have no time: they are read as written, in no time zone. */
export function showDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00.000Z`));
}
