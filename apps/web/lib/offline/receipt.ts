/**
 * Strict ISO 8601 date and time with an explicit zone: Z or ±hh:mm.
 * Seconds and fractions are optional. Lowercase separators, local times
 * and date-only values are refused so the instant never depends on the
 * device time zone or the JavaScript engine.
 */
const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:(Z)|([+-])(\d{2}):(\d{2}))$/;

interface Instant {
  seconds: number;
  nanos: number;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Days since 1970-01-01 in the proleptic Gregorian calendar. */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/**
 * Parse a strict ISO instant without Date.parse, whose handling of
 * out-of-range fields and long fractions differs between engines.
 */
export function parseIsoInstant(value: unknown): Instant | null {
  if (typeof value !== 'string') return null;
  const match = ISO_INSTANT.exec(value);
  if (!match) return null;
  const [, ys, mos, ds, hs, mis, ss, frac, zulu, sign, ohs, oms] = match;
  const year = Number(ys);
  const month = Number(mos);
  const day = Number(ds);
  const hour = Number(hs);
  const minute = Number(mis);
  const second = ss === undefined ? 0 : Number(ss);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  let offsetSeconds = 0;
  if (!zulu) {
    const offsetHours = Number(ohs);
    const offsetMinutes = Number(oms);
    if (offsetHours > 23 || offsetMinutes > 59) return null;
    // "-00:00" means an unknown local offset (RFC 3339), not an explicit zone.
    if (sign === '-' && offsetHours === 0 && offsetMinutes === 0) return null;
    offsetSeconds = (sign === '-' ? -1 : 1) * (offsetHours * 3600 + offsetMinutes * 60);
  }

  const seconds =
    daysFromCivil(year, month, day) * 86400 + hour * 3600 + minute * 60 + second - offsetSeconds;
  const nanos = frac === undefined ? 0 : Number(frac.padEnd(9, '0'));
  return { seconds, nanos };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Accept a server response as proof of storage only when it names a
 * persisted event for the same employee, action and instant that was
 * sent. An HTTP success status alone is not a receipt.
 */
export function matchesReceipt(
  payload: unknown,
  employeeId: string,
  sent: { type: string; occurredAt: string },
): boolean {
  if (!isRecord(payload)) return false;
  const event = payload.event;
  if (!isRecord(event)) return false;

  const id = event.id;
  if (typeof id !== 'string' || id.trim() === '') return false;
  if (typeof employeeId !== 'string' || employeeId.trim() === '') return false;
  if (event.employeeId !== employeeId) return false;
  if (typeof sent?.type !== 'string' || event.type !== sent.type) return false;

  const received = parseIsoInstant(event.occurredAt);
  const expected = parseIsoInstant(sent.occurredAt);
  if (!received || !expected) return false;
  return received.seconds === expected.seconds && received.nanos === expected.nanos;
}
