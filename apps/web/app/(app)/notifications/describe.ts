import type { NotificationDto } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';

const COPY = {
  fr: {
    missing_checkout: 'Le {date}. Demandez une correction dans Mon espace.',
    missing_checkouts: '{count} personne(s) le {date}, {branch}.',
    deadline: '{title}, {name} : {date}.',
  },
  en: {
    missing_checkout: 'On {date}. Ask for a correction in My space.',
    missing_checkouts: 'People: {count}, on {date}, {branch}.',
    deadline: '{title}, {name}: {date}.',
  },
  ar: {
    missing_checkout: 'يوم {date}. اطلب تصحيحًا من مساحتك.',
    missing_checkouts: 'عدد الأشخاص: {count}، يوم {date}، {branch}.',
    deadline: '{title}، {name}: {date}.',
  },
} satisfies Record<Locale, Record<string, string>>;

const fill = (text: string, values: Record<string, unknown>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? '—'));

function calendarDay(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

/** Where to act on a notification, and what it is about in one line. */
export function describe(
  { kind, data }: Pick<NotificationDto, 'kind' | 'data'>,
  locale: Locale,
  day: (date: string) => string,
): { detail: string | null; href: string | null } {
  const values = data ?? {};
  const t = COPY[locale];
  const date = calendarDay(values.date ?? values.due);
  const named = {
    ...values,
    date: date ? day(date) : undefined,
    branch: values.branchName,
    name: values.employeeName,
  };
  if (kind === 'attendance.missing_checkout')
    return { detail: fill(t.missing_checkout, named), href: '/me' };
  if (kind === 'attendance.missing_checkouts') {
    if (!date) return { detail: fill(t.missing_checkouts, named), href: '/reports' };
    const period = new URLSearchParams({ from: String(date), to: String(date) });
    return { detail: fill(t.missing_checkouts, named), href: `/reports?${period}` };
  }
  if (kind.startsWith('hr.deadline.')) return { detail: fill(t.deadline, named), href: '/hr' };
  if (kind.startsWith('swap.')) return { detail: null, href: '/swaps' };
  // Requests go to those who decide, answers to the person who asked.
  const detail = typeof values.employeeName === 'string' ? values.employeeName : null;
  if (/\.requested$/.test(kind)) return { detail, href: '/requests' };
  if (/\.(approved|rejected)$/.test(kind)) return { detail, href: '/me' };
  return { detail, href: null };
}
