import { assignLowestCost } from './assign';
import { addRotaDays, datePoints, rotaWeekday } from './plan';
import { ROTA_RULES } from './rules';
import { assignmentOn, type SwapPerson, type SwapShift } from './swap';

export interface StaffingPerson extends SwapPerson {
  id: string;
  /** Fairness points, already balanced for newcomers. */
  points: number;
  /** First day in the company. */
  startDate: string;
}

export interface StaffingShift extends SwapShift {
  from: string;
  /** Last day, included. Null when the shift has no end. */
  to: string | null;
}

export interface StaffingInput {
  from: string;
  days: number;
  shifts: readonly StaffingShift[];
  people: readonly StaffingPerson[];
  absentIds: readonly string[];
  minimums: readonly { shiftId: string; staff: number }[];
  holidays: readonly { date: string; name: string }[];
  staffHolidays: boolean;
}

/** Why someone cannot take a shift. The first rule that fails is given. */
export const STAFFING_REFUSALS = [
  'absent',
  'leave',
  'not_started',
  'works',
  'rest',
  'days',
] as const;
export type StaffingRefusal = (typeof STAFFING_REFUSALS)[number];

/** The figures that make a replacement allowed. */
export interface StaffingFacts {
  /** Minutes of rest. Null when no work is planned in the six days on that side. */
  restBefore: number | null;
  restAfter: number | null;
  /** Working days in a row, this one included. */
  run: number;
}

export interface StaffingCandidate extends StaffingFacts {
  employeeId: string;
  points: number;
}

export interface StaffingCell {
  date: string;
  shiftId: string;
  planned: number;
  onLeave: number;
  absent: number;
  present: number;
  minimum: number;
  missing: number;
}

export interface StaffingGap {
  date: string;
  shiftId: string;
  missing: number;
  /** Lowest points first, limited to the first ones. */
  candidates: StaffingCandidate[];
  candidateCount: number;
  /** Most frequent refusal, when there is no candidate. */
  blocked: { reason: StaffingRefusal; count: number } | null;
  /** People of the overall suggestion. */
  suggested: string[];
}

export interface StaffingPlan {
  dates: string[];
  holidays: { date: string; name: string }[];
  /** Only the shifts that run on each date. */
  cells: StaffingCell[];
  gaps: StaffingGap[];
}

/** Work planned for one person: the shift of each worked date. */
type Work = Map<string, SwapShift>;
interface Worker {
  person: StaffingPerson;
  absent: boolean;
  work: Work;
}
interface Allowed {
  worker: Worker;
  facts: StaffingFacts;
}

const DAY = 1440;
const MAX_RUN = ROTA_RULES.maxConsecutiveDays;
export const STAFFING_SHOWN_CANDIDATES = 10;
/** Leaving a place empty costs more than any choice of people. */
const NOBODY = 1e9;
const FORBIDDEN = 1e12;

const covers = ({ from, to }: { from: string; to: string | null }, date: string) =>
  from <= date && (to === null || to >= date);

const onLeave = (person: StaffingPerson, date: string) =>
  person.leaves.some((leave) => covers(leave, date));

const lastMinute = ({ startMinute, endMinute }: SwapShift) =>
  endMinute > startMinute ? endMinute : endMinute + DAY;

const runsOn = (shift: SwapShift, date: string) =>
  shift.workingDays.includes(rotaWeekday(date));

const datesFrom = (from: string, days: number) =>
  Array.from({ length: days }, (_, index) => addRotaDays(from, index));

/** The shift attendance would expect that date, leave not counted. */
function plannedShift(person: StaffingPerson, date: string): SwapShift | null {
  const shift = assignmentOn(person.assignments, date).assignment?.shift;
  return shift && runsOn(shift, date) ? shift : null;
}

function workOf(person: StaffingPerson, dates: readonly string[]): Work {
  const work: Work = new Map();
  for (const date of dates) {
    const shift = plannedShift(person, date);
    if (shift && !onLeave(person, date)) work.set(date, shift);
  }
  return work;
}

/** Shortest rest on one side of the shift, among the six nearest days. */
function restOn(work: Work, shift: SwapShift, date: string, side: 1 | -1) {
  let shortest: number | null = null;
  for (let distance = 1; distance <= MAX_RUN; distance += 1) {
    const other = work.get(addRotaDays(date, side * distance));
    if (!other) continue;
    const [first, second] = side === 1 ? [shift, other] : [other, shift];
    const rest = distance * DAY + second.startMinute - lastMinute(first);
    if (shortest === null || rest < shortest) shortest = rest;
  }
  return shortest;
}

function runWith(work: Work, date: string): number {
  let run = 1;
  for (const side of [-1, 1]) {
    for (let day = side; work.has(addRotaDays(date, day)); day += side) run += 1;
  }
  return run;
}

/** Can this person take the shift that date? Gives the figures or the refusal. */
function check(
  { person, absent, work }: Worker,
  shift: SwapShift,
  date: string,
): StaffingFacts | StaffingRefusal {
  if (absent) return 'absent';
  if (onLeave(person, date)) return 'leave';
  if (person.startDate > date) return 'not_started';
  if (work.has(date)) return 'works';
  const restBefore = restOn(work, shift, date, -1);
  const restAfter = restOn(work, shift, date, 1);
  if ([restBefore, restAfter].some((rest) => rest !== null && rest < ROTA_RULES.restMinutes)) {
    return 'rest';
  }
  const run = runWith(work, date);
  return run > MAX_RUN ? 'days' : { restBefore, restAfter, run };
}

/** The grid: planned, away, present and needed, for each shift that runs. */
function countCells(input: StaffingInput, dates: readonly string[]): StaffingCell[] {
  const absent = new Set(input.absentIds);
  const closed = new Set(
    input.staffHolidays ? [] : input.holidays.map(({ date }) => date),
  );
  const minimums = new Map(input.minimums.map(({ shiftId, staff }) => [shiftId, staff]));
  return dates.flatMap((date) => {
    const planned = input.people.map((person) => ({
      person,
      shiftId: plannedShift(person, date)?.id,
    }));
    return input.shifts.flatMap((shift) => {
      const team = planned.filter(({ shiftId }) => shiftId === shift.id);
      if (!runsOn(shift, date) || (team.length === 0 && !covers(shift, date))) return [];
      const leave = team.filter(({ person }) => onLeave(person, date)).length;
      const away = team.filter(
        ({ person }) => absent.has(person.id) && !onLeave(person, date),
      ).length;
      const present = team.length - leave - away;
      const minimum = closed.has(date) ? 0 : (minimums.get(shift.id) ?? team.length);
      return {
        date,
        shiftId: shift.id,
        planned: team.length,
        onLeave: leave,
        absent: away,
        present,
        minimum,
        missing: Math.max(0, minimum - present),
      };
    });
  });
}

/** The gap alone, before the overall suggestion. Workers come lowest points first. */
function describeGap(
  { date, shiftId, missing }: StaffingCell,
  shift: SwapShift,
  workers: readonly Worker[],
): StaffingGap {
  const candidates: StaffingCandidate[] = [];
  const refusals = new Map<StaffingRefusal, number>();
  for (const worker of workers) {
    const result = check(worker, shift, date);
    if (typeof result === 'string') refusals.set(result, (refusals.get(result) ?? 0) + 1);
    else {
      const { id: employeeId, points } = worker.person;
      candidates.push({ employeeId, points, ...result });
    }
  }
  let blocked: StaffingGap['blocked'] = null;
  if (candidates.length === 0) {
    for (const reason of STAFFING_REFUSALS) {
      const count = refusals.get(reason) ?? 0;
      if (count > (blocked?.count ?? 0)) blocked = { reason, count };
    }
  }
  return {
    date,
    shiftId,
    missing,
    candidates: candidates.slice(0, STAFFING_SHOWN_CANDIDATES),
    candidateCount: candidates.length,
    blocked,
    suggested: [],
  };
}

/**
 * Fills as many places of one date as the rules allow, then prefers the lowest
 * points. Gives the worker of each filled place.
 */
function chooseForDate(
  gaps: readonly StaffingGap[],
  shifts: ReadonlyMap<string, SwapShift>,
  workers: readonly Worker[],
  points: ReadonlyMap<string, number>,
): { gap: StaffingGap; worker: Worker }[] {
  const slots = gaps.flatMap((gap) => {
    const shift = shifts.get(gap.shiftId);
    if (!shift) return [];
    const allowed = new Set(
      workers.filter((worker) => typeof check(worker, shift, gap.date) !== 'string'),
    );
    // More places than allowed people could never be filled.
    const places = Math.min(gap.missing, allowed.size);
    return Array.from({ length: places }, () => ({ gap, allowed }));
  });
  if (slots.length === 0) return [];
  const cost = slots.map(({ allowed }) => [
    ...workers.map((worker, index) => {
      if (!allowed.has(worker)) return FORBIDDEN;
      const tenths = Math.round((points.get(worker.person.id) ?? 0) * 10);
      // The position only decides between equal points.
      return tenths * workers.length + index;
    }),
    ...slots.map(() => NOBODY),
  ]);
  return assignLowestCost(cost).flatMap((column, slot) => {
    const worker = workers[column];
    return worker ? [{ gap: slots[slot].gap, worker }] : [];
  });
}

/**
 * Shows which shifts are short if some people are away, and who could replace
 * them. Pure: the same input gives the same answer and nothing is stored.
 *
 * The overall suggestion goes day by day and counts the replacements already
 * suggested, so the rules hold across days. An earlier choice can leave a later
 * day short: it is a suggestion, not the best answer for the whole period.
 */
export function simulateStaffing(input: StaffingInput): StaffingPlan {
  const dates = datesFrom(input.from, input.days);
  const window = datesFrom(addRotaDays(input.from, -MAX_RUN), input.days + 2 * MAX_RUN);
  const absent = new Set(input.absentIds);
  const shifts = new Map(input.shifts.map((shift) => [shift.id, shift]));
  const workers: Worker[] = [...input.people]
    .sort((a, b) => a.points - b.points || (a.id < b.id ? -1 : 1))
    .map((person) => ({
      person,
      absent: absent.has(person.id),
      work: workOf(person, window),
    }));
  const cells = countCells(input, dates);
  const gaps = cells.flatMap((cell) => {
    const shift = shifts.get(cell.shiftId);
    return cell.missing > 0 && shift ? [describeGap(cell, shift, workers)] : [];
  });

  const holidays = new Set(input.holidays.map(({ date }) => date));
  // Gaps are described above from the real plan; only then does it change.
  const points = new Map(input.people.map(({ id, points: value }) => [id, value]));
  for (const date of dates) {
    const ofDate = gaps.filter((gap) => gap.date === date);
    for (const { gap, worker } of chooseForDate(ofDate, shifts, workers, points)) {
      const shift = shifts.get(gap.shiftId);
      if (!shift) continue;
      const { id } = worker.person;
      gap.suggested.push(id);
      worker.work.set(date, shift);
      points.set(id, (points.get(id) ?? 0) + datePoints(shift, date, holidays));
    }
  }
  return {
    dates,
    holidays: input.holidays.filter(({ date }) => dates.includes(date)),
    cells,
    gaps,
  };
}
