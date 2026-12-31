import type { AttendanceStatus } from '@nawba/shared';
import type { Locale } from './i18n/locales';
import type { Messages } from './i18n/messages';

function intlLocale(locale: Locale): string {
  return locale === 'ar' ? 'ar-DZ-u-nu-latn' : locale;
}

const fallbackCommon = {
  hourShort: 'h',
  minuteShort: 'min',
};

export function formatMinutes(
  minutes: number,
  common: Messages['common'] = fallbackCommon as Messages['common'],
): string {
  if (minutes <= 0) return `0 ${common.minuteShort}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} ${common.minuteShort}`;
  if (rest === 0) return `${hours} ${common.hourShort}`;
  return `${hours} ${common.hourShort} ${rest} ${common.minuteShort}`;
}

export function formatTime(
  iso: string | null,
  timeZone: string,
  locale: Locale = 'ar',
): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(intlLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

export function formatDate(
  date: string,
  timeZone: string,
  locale: Locale = 'ar',
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone,
  }).format(new Date(`${date}T12:00:00Z`));
}

export function formatDateTime(
  iso: string | null,
  timeZone: string,
  locale: Locale = 'ar',
): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso));
}

export const statusTones: Record<
  AttendanceStatus,
  'success' | 'warning' | 'danger' | 'neutral'
> = {
  present: 'success',
  late: 'warning',
  on_leave: 'neutral',
  absent: 'danger',
  missing_checkout: 'danger',
  scheduled: 'neutral',
  working: 'success',
  incomplete: 'neutral',
  off: 'neutral',
};
