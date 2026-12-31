import type { RotaPreviewDto } from '@nawba/shared';

/**
 * Runtime checks for the rota API responses. `response.json()` is untrusted:
 * an empty object must not count as success and an incomplete proposal must
 * not reach the table.
 */

const MAX_WEEKS = 8;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

type Shape = Record<string, unknown>;

const isObject = (value: unknown): value is Shape =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === 'string';

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const every = (value: unknown, check: (item: unknown) => boolean): boolean =>
  Array.isArray(value) && value.every(check);

/** A real calendar day written YYYY-MM-DD (rejects 2026-02-30). */
export function isCalendarDay(value: unknown): value is string {
  if (!isString(value)) return false;
  const match = DAY.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC maps years 0-99 to 1900s
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const isPerson = (value: unknown): boolean =>
  isObject(value) && isString(value.id) && isString(value.name) && isString(value.number);

const isTotal = (value: unknown): boolean =>
  isObject(value) &&
  isString(value.employeeId) &&
  isNumber(value.before) &&
  isNumber(value.after);

const isAssignment = (value: unknown): boolean =>
  isObject(value) &&
  isString(value.shiftId) &&
  isString(value.employeeId) &&
  isNumber(value.points);

const isMissing = (value: unknown): boolean =>
  isObject(value) && isString(value.shiftId) && isNumber(value.staff);

const isWeek = (value: unknown): boolean =>
  isObject(value) &&
  isCalendarDay(value.from) &&
  isCalendarDay(value.to) &&
  every(value.assignments, isAssignment) &&
  every(value.missing, isMissing);

/** Body of a successful apply: how many shifts were created. */
export function isApplied(value: unknown): value is { created: number } {
  return isObject(value) && isCount(value.created);
}

/** Body of a successful preview, complete enough to render and to apply. */
export function isPreview(value: unknown): value is RotaPreviewDto {
  if (!isObject(value)) return false;
  if (!isString(value.digest) || value.digest.length === 0) return false;
  if (!every(value.employees, isPerson) || !every(value.excluded, isPerson)) return false;
  const plan = value.plan;
  if (!isObject(plan)) return false;
  if (!every(plan.totals, isTotal)) return false;
  const weeks = plan.weeks;
  return (
    Array.isArray(weeks) &&
    weeks.length >= 1 &&
    weeks.length <= MAX_WEEKS &&
    weeks.every(isWeek)
  );
}
