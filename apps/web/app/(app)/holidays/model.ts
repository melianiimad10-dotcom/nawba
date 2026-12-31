import {
  FIXED_HOLIDAYS,
  HOLIDAY_MANAGER_ROLES,
  HOLIDAY_YEARS,
  type AuthenticatedUser,
  type HolidayDto,
} from '@nawba/shared';
import type { Locale } from '@/lib/i18n/types';
import { hasAnyRole } from '@/lib/roles';
import { holidaysCopy } from './copy';

const YEARS_BEFORE = 2;
const YEARS_AFTER = 3;

export const canManageHolidays = (user: AuthenticatedUser) =>
  hasAnyRole(user, [...HOLIDAY_MANAGER_ROLES]);

/** The year asked for, or the current one when it makes no sense. */
export function chosenYear(value: string | undefined, today: string): number {
  const year = Number(value);
  const valid =
    Number.isInteger(year) && year >= HOLIDAY_YEARS.first && year <= HOLIDAY_YEARS.last;
  return valid ? year : Number(today.slice(0, 4));
}

/** A few years around today, plus the one on screen. */
export function yearChoices(current: number, today: string): number[] {
  const now = Number(today.slice(0, 4));
  const around = Array.from(
    { length: YEARS_BEFORE + YEARS_AFTER + 1 },
    (_, index) => now - YEARS_BEFORE + index,
  );
  return [...new Set([...around, current])]
    .filter((year) => year >= HOLIDAY_YEARS.first && year <= HOLIDAY_YEARS.last)
    .sort((a, b) => a - b);
}

/** Fixed legal days of a year that are not in the list yet. */
export function missingFixedDays(year: number, holidays: HolidayDto[], locale: Locale) {
  const known = new Set(holidays.map(({ date }) => date));
  return FIXED_HOLIDAYS.map(({ key, monthDay }) => ({
    date: `${year}-${monthDay}`,
    name: holidaysCopy[locale].fixed[key],
  })).filter(({ date }) => !known.has(date));
}

/**
 * A proposed day is stored in the language of whoever saved it. Others read
 * it in theirs. A name typed by hand is shown as written.
 */
export function holidayName({ date, name }: Pick<HolidayDto, 'date' | 'name'>, locale: Locale) {
  const fixed = FIXED_HOLIDAYS.find(({ monthDay }) => date.endsWith(monthDay));
  const proposed =
    fixed && Object.values(holidaysCopy).some((copy) => copy.fixed[fixed.key] === name);
  return proposed ? holidaysCopy[locale].fixed[fixed.key] : name;
}

export const within = (holidays: HolidayDto[], from: string, to: string) =>
  holidays.filter(({ date }) => date >= from && date <= to);

/** Calendar days have no time: they are read as written, in no time zone. */
export function holidayDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00.000Z`));
}
