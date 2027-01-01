import { assignLowestCost } from './assign';
import { dayPoints, isNight, isWeekend, ROTA_RULES } from './rules';

export interface RotaShift {
  id: string;
  startMinute: number;
  endMinute: number;
  workingDays: readonly number[];
}

export interface RotaEmployee {
  id: string;
  /** Points carried from the past, already balanced for newcomers. */
  points: number;
  /** The shift worked when the rota gives nothing. */
  usualShiftId: string | null;
  /** The shift worked just before the first week. */
  previousShiftId: string | null;
  /** Approved leave, dates included. */
  leaves: readonly { from: string; to: string }[];
}

export interface RotaInput {
  /** First day, YYYY-MM-DD. Each rota week lasts seven days from there. */
  from: string;
  weeks: number;
  shifts: readonly RotaShift[];
  needs: readonly { shiftId: string; staff: number }[];
  employees: readonly RotaEmployee[];
  /** Public holidays, YYYY-MM-DD. */
  holidays?: ReadonlySet<string>;
}

export interface RotaWeek {
  from: string;
  to: string;
  assignments: { shiftId: string; employeeId: string; points: number }[];
  /** Places nobody could take without breaking a rule. */
  missing: { shiftId: string; staff: number }[];
}

export interface RotaPlan {
  weeks: RotaWeek[];
  totals: { employeeId: string; before: number; after: number }[];
}

const DAY = 1440;
const WEEK_DAYS = 7;
/** Points are compared first; keeping the same shift only decides equal cases. */
const POINT_COST = 1000;
const FORBIDDEN = 1e12;
const NOBODY = 1e9;
const NO_HOLIDAY: ReadonlySet<string> = new Set();

export function addRotaDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Monday is 1 and Sunday is 7, as in shift definitions. */
export function rotaWeekday(date: string): number {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay() || WEEK_DAYS;
}

const lastMinute = (shift: RotaShift) =>
  shift.endMinute > shift.startMinute ? shift.endMinute : shift.endMinute + DAY;

/** Positions of the working days in a week that starts on `firstWeekday`. */
function workedDays(shift: RotaShift, firstWeekday: number): number[] {
  return Array.from({ length: WEEK_DAYS }, (_, index) => index).filter((index) =>
    shift.workingDays.includes(((firstWeekday - 1 + index) % WEEK_DAYS) + 1),
  );
}

/** Points of one date on a shift. */
export function datePoints(
  shift: RotaShift,
  date: string,
  holidays: ReadonlySet<string> = NO_HOLIDAY,
): number {
  const weekday = rotaWeekday(date);
  if (!shift.workingDays.includes(weekday)) return 0;
  return dayPoints(isNight(shift.startMinute, lastMinute(shift)), isWeekend(weekday) || holidays.has(date));
}

/** Points of an ordinary week, without any public holiday. */
export function weekPoints(shift: RotaShift): number {
  const night = isNight(shift.startMinute, lastMinute(shift));
  return shift.workingDays.reduce((sum, weekday) => sum + dayPoints(night, isWeekend(weekday)), 0);
}

/** Points of the seven days that start on `from`, public holidays included. */
export function pointsFrom(
  shift: RotaShift,
  from: string,
  holidays: ReadonlySet<string> = NO_HOLIDAY,
): number {
  return Array.from({ length: WEEK_DAYS }, (_, index) =>
    datePoints(shift, addRotaDays(from, index), holidays),
  ).reduce((sum, points) => sum + points, 0);
}

/** Can one person work `before` for a week, then `after` the next week? */
export function canFollow(
  before: RotaShift | undefined,
  after: RotaShift | undefined,
  firstWeekday: number,
): boolean {
  if (!before || !after) return true;
  const [ending, starting] = [workedDays(before, firstWeekday), workedDays(after, firstWeekday)];
  const last = ending.at(-1);
  const first = starting.at(0);
  if (last === undefined || first === undefined) return true;
  const rest = (WEEK_DAYS + first) * DAY + after.startMinute - (last * DAY + lastMinute(before));
  if (rest < ROTA_RULES.restMinutes) return false;
  let run = 0;
  for (let index = WEEK_DAYS - 1; ending.includes(index); index -= 1) run += 1;
  for (let index = 0; starting.includes(index); index += 1) run += 1;
  return run <= ROTA_RULES.maxConsecutiveDays;
}

/** Can the shift be repeated at all, with its daily and weekly rest? */
export function isWorkable(shift: RotaShift): boolean {
  return (
    shift.workingDays.length <= ROTA_RULES.maxConsecutiveDays &&
    DAY - (lastMinute(shift) - shift.startMinute) >= ROTA_RULES.restMinutes
  );
}

/**
 * Shares out the shifts week by week. Each week it picks, among every allowed
 * sharing, the one that keeps the totals closest (lowest sum of squares).
 * The same input always gives the same plan.
 */
export function planRota(input: RotaInput): RotaPlan {
  const { shifts, firstWeekday, employees, total, previous, slots, shiftOf } = prepareRota(input);
  const weeks: RotaWeek[] = [];
  for (let index = 0; index < input.weeks; index += 1) {
    const from = addRotaDays(input.from, index * WEEK_DAYS);
    const to = addRotaDays(from, WEEK_DAYS - 1);
    const points = new Map(input.shifts.map((shift) => [shift.id, pointsFrom(shift, from, input.holidays)]));
    const pointsOf = (id: string | null) => (id ? (points.get(id) ?? 0) : 0);
    const allowed = (employee: RotaEmployee, shift: RotaShift) =>
      isWorkable(shift) &&
      canFollow(shiftOf(previous.get(employee.id)), shift, firstWeekday) &&
      // Someone given nothing next week goes back to the usual shift.
      canFollow(shift, shiftOf(employee.usualShiftId), firstWeekday) &&
      !workedDays(shift, firstWeekday).some((day) => {
        const date = addRotaDays(from, day);
        return employee.leaves.some((leave) => leave.from <= date && date <= leave.to);
      });
    // Identical slots share a read-only cost row for this week.
    const rowsByShift = new Map<string, number[]>();
    function costFor(shiftId: string) {
      const cached = rowsByShift.get(shiftId);
      if (cached) return cached;
      const shift = shifts.get(shiftId);
      if (!shift) throw new Error('Unknown shift');
      const row = employees.map((employee) => {
        if (!allowed(employee, shift)) return FORBIDDEN;
        const now = total.get(employee.id) ?? 0;
        const taken = (now + pointsOf(shiftId)) ** 2;
        const usual = (now + pointsOf(employee.usualShiftId)) ** 2;
        const change = previous.get(employee.id) === shiftId ? 0 : 1;
        return Math.round((taken - usual) * POINT_COST) + change;
      });
      const costs = row.concat(new Array<number>(slots.length).fill(NOBODY));
      rowsByShift.set(shiftId, costs);
      return costs;
    }
    const cost = slots.map(costFor);
    const chosen = slots.length > 0 ? assignLowestCost(cost) : [];
    const week: RotaWeek = { from, to, assignments: [], missing: [] };
    const given = new Map<string, string>();
    slots.forEach((shiftId, slot) => {
      const employee = employees[chosen[slot]];
      if (employee) {
        given.set(employee.id, shiftId);
        week.assignments.push({
          shiftId,
          employeeId: employee.id,
          points: pointsOf(shiftId),
        });
        return;
      }
      const missing = week.missing.find((item) => item.shiftId === shiftId);
      if (missing) missing.staff += 1;
      else week.missing.push({ shiftId, staff: 1 });
    });
    for (const employee of employees) {
      const shiftId = given.get(employee.id) ?? employee.usualShiftId;
      previous.set(employee.id, shiftId);
      total.set(employee.id, (total.get(employee.id) ?? 0) + pointsOf(shiftId));
    }
    weeks.push(week);
  }
  return {
    weeks,
    totals: employees.map(({ id, points }) => ({
      employeeId: id,
      before: points,
      after: total.get(id) ?? points,
    })),
  };
}

function prepareRota(input: RotaInput) {
  const shifts = new Map(input.shifts.map((shift) => [shift.id, shift]));
  const firstWeekday = rotaWeekday(input.from);
  const employees = [...input.employees].sort((a, b) => (a.id < b.id ? -1 : 1));
  const total = new Map(employees.map(({ id, points }) => [id, points]));
  const previous = new Map(employees.map(({ id, previousShiftId }) => [id, previousShiftId]));
  const slots = input.needs.flatMap(({ shiftId, staff }) => Array.from({ length: staff }, () => shiftId));
  const shiftOf = (id: string | null | undefined) => (id ? shifts.get(id) : undefined);

  return { shifts, firstWeekday, employees, total, previous, slots, shiftOf };
}
