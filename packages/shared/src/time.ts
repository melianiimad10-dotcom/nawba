/**
 * Interpret localized clock parts as UTC to measure the offset at this
 * instant. Some Intl implementations render midnight as 24, which would
 * advance Date.UTC by another day without normalization.
 */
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

/**
 * Convert a local minute to an instant using the offset at an approximate
 * UTC time. This one-pass estimate can be ambiguous near a daylight-saving
 * transition and does not choose between repeated local times.
 */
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
