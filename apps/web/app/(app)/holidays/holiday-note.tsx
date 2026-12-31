import type { HolidayDto } from '@nawba/shared';
import { apiFetch } from '@/lib/api';
import type { Locale } from '@/lib/i18n/types';
import { getSessionToken } from '@/lib/session';
import { fill } from '../fairness/copy';
import { holidaysCopy } from './copy';
import { holidayDate, holidayName, within } from './model';
import './holidays.css';

/** Names the public holidays of a period, so that « off » is understood. */
export async function HolidayNote({
  from,
  to,
  locale,
}: {
  from: string;
  to: string;
  locale: Locale;
}) {
  const token = await getSessionToken();
  const years = [...new Set([from.slice(0, 4), to.slice(0, 4)])];
  const lists = await Promise.all(
    years.map((year) =>
      apiFetch<HolidayDto[]>(`/api/holidays?year=${year}`, {}, token).catch(() => []),
    ),
  );
  const days = within(lists.flat(), from, to);
  if (days.length === 0) return null;
  const named = days.map((day) => `${holidayName(day, locale)} (${holidayDate(day.date, locale)})`);
  return (
    <p className="holiday-note" role="note">
      {fill(holidaysCopy[locale].note, { days: named.join(locale === 'ar' ? '، ' : ', ') })}
    </p>
  );
}
