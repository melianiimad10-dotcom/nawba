/** The rules of the rota, in one place, so that anyone can read or change them. */
export const ROTA_RULES = {
  /** Night hours of Algerian law 90-11, article 27. To be confirmed by a lawyer. */
  nightStart: 21 * 60,
  nightEnd: 5 * 60,
  /** Fewer night minutes than this do not make a night. */
  nightMinutes: 180,
  /** Monday is 1. Friday and Saturday are the Algerian weekend. */
  weekend: [5, 6] as readonly number[],
  nightPoints: 1,
  /** A weekend day or a public holiday. A day that is both counts once. */
  weekendPoints: 1,
  /** Rest between two working days, in minutes. */
  restMinutes: 11 * 60,
  maxConsecutiveDays: 6,
  historyDays: 84,
} as const;

const DAY = 1440;

/** Shared minutes of two spans, in minutes after the same midnight. */
function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

/** True when a span of local time holds enough night hours. It may pass midnight. */
export function isNight(startMinute: number, endMinute: number): boolean {
  const { nightStart, nightEnd, nightMinutes } = ROTA_RULES;
  let minutes = 0;
  for (const offset of [-DAY, 0, DAY]) {
    minutes += overlap(
      startMinute,
      endMinute,
      nightStart + offset,
      nightEnd + DAY + offset,
    );
  }
  return minutes >= nightMinutes;
}

export const isWeekend = (weekday: number) => ROTA_RULES.weekend.includes(weekday);

/**
 * One worked day: nothing, a night, a day others have off, or both.
 * `restDay` is true on a weekend day and on a public holiday.
 */
export function dayPoints(night: boolean, restDay: boolean): number {
  return (
    (night ? ROTA_RULES.nightPoints : 0) + (restDay ? ROTA_RULES.weekendPoints : 0)
  );
}
