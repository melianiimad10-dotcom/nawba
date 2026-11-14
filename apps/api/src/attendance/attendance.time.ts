const MINUTES_PER_DAY = 24 * 60;

function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const values: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  const hour = values.hour === '24' ? '00' : values.hour;
  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(hour),
    Number(values.minute),
    Number(values.second),
  );

  return Math.round((asUtc - date.getTime()) / 60_000);
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function zonedDateTimeToUtc(
  date: string,
  minuteOfDay: number,
  timeZone: string,
): Date {
  const base = new Date(`${date}T00:00:00.000Z`);
  const approximate = new Date(base.getTime() + minuteOfDay * 60_000);
  const offset = getTimeZoneOffsetMinutes(approximate, timeZone);
  return new Date(base.getTime() + (minuteOfDay - offset) * 60_000);
}

export function dateRangeInTimeZone(
  date: string,
  timeZone: string,
): { start: Date; end: Date } {
  return {
    start: zonedDateTimeToUtc(date, 0, timeZone),
    end: zonedDateTimeToUtc(addDays(date, 1), 0, timeZone),
  };
}

export function todayInTimeZone(
  timeZone: string,
  now = new Date(),
): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function weekdayInTimeZone(date: string, timeZone: string): number {
  const midday = zonedDateTimeToUtc(date, 12 * 60, timeZone);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(midday);
  const weekdays: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return weekdays[weekday] ?? 1;
}

export function shiftWindow(
  date: string,
  startMinute: number,
  endMinute: number,
  timeZone: string,
): { start: Date; end: Date } {
  const start = zonedDateTimeToUtc(date, startMinute, timeZone);
  const endDate = endMinute > startMinute ? date : addDays(date, 1);
  const end = zonedDateTimeToUtc(endDate, endMinute, timeZone);
  return { start, end };
}

export { MINUTES_PER_DAY };
