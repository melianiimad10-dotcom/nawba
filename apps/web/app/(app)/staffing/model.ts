import {
  STAFFING_MAX_ABSENT,
  type FairnessRow,
  type StaffingCandidate,
  type StaffingCell,
  type StaffingDto,
  type StaffingRequest,
} from '@nawba/shared';
import type { BadgeTone } from '@/components/ui/badge';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { StaffingCopy } from './copy';

export interface StaffingValues {
  branchId: string;
  from: string;
  days: number;
  absentIds: string[];
  /** Typed text by shift. Empty keeps the planned number. */
  minimums: Record<string, string>;
  staffHolidays: boolean;
}

export function toRequest({ minimums, ...values }: StaffingValues): StaffingRequest {
  return {
    ...values,
    minimums: Object.entries(minimums)
      .filter(([, text]) => text.trim() !== '')
      .map(([shiftId, text]) => ({ shiftId, staff: Number(text) })),
  };
}

/** Adds or removes one person, up to the limit of the server. */
export function toggle(ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((item) => item !== id);
  return ids.length < STAFFING_MAX_ABSENT ? [...ids, id] : ids;
}

/** Chosen people always stay visible, whatever is typed. */
export function matching(rows: FairnessRow[], chosen: string[], text: string) {
  const search = text.trim().toLocaleLowerCase();
  return rows.filter(
    ({ employeeId, employeeName, employeeNumber }) =>
      chosen.includes(employeeId) ||
      `${employeeName} ${employeeNumber}`.toLocaleLowerCase().includes(search),
  );
}

export type CellState = 'short' | 'holiday' | 'notNeeded' | 'covered';

export const CELL_TONES: Record<CellState, BadgeTone> = {
  short: 'danger',
  holiday: 'info',
  notNeeded: 'neutral',
  covered: 'success',
};

export function cellState(cell: StaffingCell, holiday: boolean): CellState {
  if (cell.missing > 0) return 'short';
  if (cell.minimum > 0) return 'covered';
  return holiday ? 'holiday' : 'notNeeded';
}

export function totals({ gaps }: StaffingDto) {
  return {
    gaps: gaps.length,
    places: gaps.reduce((sum, { missing }) => sum + missing, 0),
    found: gaps.reduce((sum, { suggested }) => sum + suggested.length, 0),
  };
}

export const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

export const number = (value: number, locale: Locale) =>
  new Intl.NumberFormat(locale === 'ar' ? 'ar-DZ' : locale).format(value);

/** Whole hours, and minutes only when there are some. */
export function duration(minutes: number, locale: Locale): string {
  const [hour, minute] = locale === 'ar' ? ['سا', 'د'] : ['h', 'min'];
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} ${hour}${rest ? ` ${rest} ${minute}` : ''}`;
}

/** Why the person is allowed, in short sentences. */
export function facts(
  { restBefore, restAfter, run }: StaffingCandidate,
  t: StaffingCopy,
  locale: Locale,
): string[] {
  const rest = (minutes: number | null, some: string, none: string) =>
    minutes === null ? none : fill(some, { time: duration(minutes, locale) });
  return [
    t.free,
    rest(restBefore, t.before, t.clearBefore),
    rest(restAfter, t.after, t.clearAfter),
    fill(t.run, { n: run }),
  ];
}

/** The weekday matters here, the year does not: 90 days at most. */
export function showDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00.000Z`));
}
