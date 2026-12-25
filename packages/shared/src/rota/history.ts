import { dayPoints, isNight, isWeekend } from './rules';

export interface WorkedSpan {
  /** Local date of arrival. */
  date: string;
  weekday: number;
  /** Local minutes after midnight of that date. The end may pass 1440. */
  startMinute: number;
  endMinute: number;
}

export interface Burden {
  nights: number;
  /** Weekend days and public holidays. */
  weekendDays: number;
  points: number;
}

/** Counts each date once, however many times the person came back that day. */
export function countBurden(
  spans: readonly WorkedSpan[],
  holidays: ReadonlySet<string> = new Set(),
): Burden {
  const nights = new Set<string>();
  const weekendDays = new Set<string>();
  for (const span of spans) {
    if (isNight(span.startMinute, span.endMinute)) nights.add(span.date);
    if (isWeekend(span.weekday) || holidays.has(span.date)) weekendDays.add(span.date);
  }
  return {
    nights: nights.size,
    weekendDays: weekendDays.size,
    points: nights.size * dayPoints(true, false) + weekendDays.size * dayPoints(false, true),
  };
}

/**
 * A newcomer has worked no night yet. Without this, they would get them all.
 * Days before their arrival therefore count at the average of the team.
 */
export function balanceNewcomers(
  people: readonly { points: number; daysPresent: number }[],
  windowDays: number,
): number[] {
  const days = people.reduce((sum, person) => sum + person.daysPresent, 0);
  const points = people.reduce((sum, person) => sum + person.points, 0);
  const daily = days > 0 ? points / days : 0;
  return people.map((person) => {
    const missing = Math.max(0, windowDays - person.daysPresent);
    return Math.round((person.points + daily * missing) * 10) / 10;
  });
}
