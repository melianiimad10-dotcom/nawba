import { addRotaDays, rotaWeekday, type RotaShift } from './plan';
import { ROTA_RULES } from './rules';

export interface SwapShift extends RotaShift {
  name: string;
  branchId: string;
}

export interface SwapAssignment {
  id: string;
  from: string;
  /** Last day, included. Null when the assignment has no end. */
  to: string | null;
  shift: SwapShift;
}

export interface SwapPerson {
  assignments: readonly SwapAssignment[];
  /** Approved leave, dates included. */
  leaves: readonly { from: string; to: string }[];
}

export const SWAP_SIDES = ['requester', 'colleague'] as const;
export type SwapSide = (typeof SWAP_SIDES)[number];
export type SwapPair = Record<SwapSide, SwapPerson>;

/** What one person has on one date, before the exchange. */
export interface SwapDayShift {
  shiftId: string;
  name: string;
  startMinute: number;
  endMinute: number;
  /** False on a day off of this shift. */
  works: boolean;
}

export type SwapDay = { date: string } & Record<SwapSide, SwapDayShift | null>;

export type SwapProblemKind =
  /** Under 11 hours between two working days. */
  | 'rest'
  /** Over 6 working days in a row. */
  | 'days'
  /** Approved leave on a day that would be worked. */
  | 'leave'
  /** No assignment that day: there is nothing to give. */
  | 'no_shift'
  /** Two shifts start the same day, or the shift belongs to another branch. */
  | 'unclear'
  /** Both would work exactly the same. */
  | 'same'
  /** The first day has already come. */
  | 'started'
  /** Someone is no longer active in the branch. */
  | 'gone'
  /** The shifts are no longer those both people agreed on. */
  | 'changed'
  /** A rule stops the other person. Employees are not told which one. */
  | 'other';

export interface SwapProblem {
  kind: SwapProblemKind;
  side: SwapSide | null;
  date: string | null;
}

export interface SwapPeriod {
  from: string;
  to: string;
}

export interface SwapRow {
  shiftId: string;
  branchId: string;
  from: string;
  to: string | null;
}

const DAY = 1440;
const MAX_RUN = ROTA_RULES.maxConsecutiveDays;

export const otherSide = (side: SwapSide): SwapSide =>
  side === 'requester' ? 'colleague' : 'requester';

function datesOf(from: string, to: string): string[] {
  const dates = [];
  for (let date = from; date <= to; date = addRotaDays(date, 1)) dates.push(date);
  return dates;
}

const covers = ({ from, to }: { from: string; to: string | null }, date: string) =>
  from <= date && (to === null || to >= date);

/**
 * The assignment attendance would choose: the latest start among those that
 * cover the date. `unclear` means two of them start on the same day.
 */
export function assignmentOn(
  assignments: readonly SwapAssignment[],
  date: string,
): { assignment: SwapAssignment | null; unclear: boolean } {
  let assignment: SwapAssignment | null = null;
  let unclear = false;
  for (const item of assignments) {
    if (!covers(item, date)) continue;
    if (!assignment || item.from > assignment.from) {
      assignment = item;
      unclear = false;
    } else if (item.from === assignment.from) unclear = true;
  }
  return { assignment, unclear };
}

const worksOn = (shift: SwapShift, date: string) =>
  shift.workingDays.includes(rotaWeekday(date));

/** Shift of both people for each date, before the exchange. */
export function swapDays(people: SwapPair, { from, to }: SwapPeriod): SwapDay[] {
  const describe = (side: SwapSide, date: string): SwapDayShift | null => {
    const shift = assignmentOn(people[side].assignments, date).assignment?.shift;
    if (!shift) return null;
    const { id: shiftId, name, startMinute, endMinute } = shift;
    return { shiftId, name, startMinute, endMinute, works: worksOn(shift, date) };
  };
  return datesOf(from, to).map((date) => ({
    date,
    requester: describe('requester', date),
    colleague: describe('colleague', date),
  }));
}

/** True when nobody's shift, hours or working days changed. Names do not count. */
export function sameSwapDays(a: readonly SwapDay[], b: readonly SwapDay[]): boolean {
  const text = (days: readonly SwapDay[]) =>
    JSON.stringify(
      days.map((day) => [
        day.date,
        ...SWAP_SIDES.map((side) => {
          const shift = day[side];
          return (
            shift && [shift.shiftId, shift.startMinute, shift.endMinute, shift.works]
          );
        }),
      ]),
    );
  return text(a) === text(b);
}

/** Days that cannot be exchanged at all, whatever the working time. */
function unusableDays(
  people: SwapPair,
  period: SwapPeriod,
  branchId: string,
): SwapProblem[] {
  const problems: SwapProblem[] = [];
  for (const side of SWAP_SIDES) {
    for (const date of datesOf(period.from, period.to)) {
      const { assignment, unclear } = assignmentOn(people[side].assignments, date);
      if (!assignment) problems.push({ kind: 'no_shift', side, date });
      else if (unclear || assignment.shift.branchId !== branchId) {
        problems.push({ kind: 'unclear', side, date });
      }
    }
  }
  return problems;
}

/** Rest, days in a row and leave of one person once the shifts are exchanged. */
function workProblems(
  people: SwapPair,
  side: SwapSide,
  { from, to }: SwapPeriod,
): SwapProblem[] {
  const inside = (date: string) => date >= from && date <= to;
  const onLeave = (date: string) => people[side].leaves.some((leave) => covers(leave, date));
  const problems: SwapProblem[] = [];
  let run = 0;
  let previous: { date: string; endsAt: number } | null = null;
  const window = datesOf(addRotaDays(from, -MAX_RUN), addRotaDays(to, MAX_RUN));
  window.forEach((date, index) => {
    const source = people[inside(date) ? otherSide(side) : side];
    const shift = assignmentOn(source.assignments, date).assignment?.shift;
    const works = shift !== undefined && worksOn(shift, date);
    if (works && inside(date) && onLeave(date)) problems.push({ kind: 'leave', side, date });
    if (!works || onLeave(date)) {
      run = 0;
      return;
    }
    run += 1;
    const startsAt = index * DAY + shift.startMinute;
    const touches = inside(date) || (previous !== null && inside(previous.date));
    if (previous && touches && startsAt - previous.endsAt < ROTA_RULES.restMinutes) {
      problems.push({ kind: 'rest', side, date });
    }
    // Reported once, and only when an exchanged day is part of the run. The window
    // holds six days before the period, so the seventh is never earlier than it.
    if (run === MAX_RUN + 1 && addRotaDays(date, -MAX_RUN) <= to) {
      problems.push({ kind: 'days', side, date });
    }
    const length = (shift.endMinute - shift.startMinute + DAY) % DAY || DAY;
    previous = { date, endsAt: startsAt + length };
  });
  return problems;
}

/** Everything that forbids the exchange, day by day. Empty means allowed. */
export function swapProblems(
  people: SwapPair,
  period: SwapPeriod,
  branchId: string,
): SwapProblem[] {
  const unusable = unusableDays(people, period, branchId);
  if (unusable.length > 0) return unusable;
  const differs = swapDays(people, period).some(
    ({ requester, colleague }) =>
      requester?.shiftId !== colleague?.shiftId && (requester?.works || colleague?.works),
  );
  if (!differs) return [{ kind: 'same', side: null, date: null }];
  return SWAP_SIDES.flatMap((side) => workProblems(people, side, period));
}

/**
 * Assignments that give one person the other's shifts during the period.
 *
 * The latest start wins, so a row that starts inside the period would win over
 * the exchange. Such a row is removed, and written again from the first later
 * day on which it would have counted. Every other day keeps its shift.
 */
export function swapRows(
  people: SwapPair,
  side: SwapSide,
  { from, to }: SwapPeriod,
): { removed: SwapAssignment[]; added: SwapRow[] } {
  const own = people[side].assignments;
  const added: SwapRow[] = [];
  for (const date of datesOf(from, to)) {
    const { assignment } = assignmentOn(people[otherSide(side)].assignments, date);
    if (!assignment) throw new Error('A day without a shift cannot be exchanged');
    const { id: shiftId, branchId } = assignment.shift;
    const last = added.at(-1);
    if (last?.shiftId === shiftId) last.to = date;
    else added.push({ shiftId, branchId, from: date, to: date });
  }
  const removed = own.filter((item) => item.from >= from && item.from <= to);
  // A hidden row can only come back the day after another one ends.
  const restarts = [to, ...own.flatMap((item) => (item.to && item.to > to ? [item.to] : []))]
    .map((date) => addRotaDays(date, 1))
    .sort();
  for (const item of removed) {
    const restart = restarts.find((date) => assignmentOn(own, date).assignment === item);
    if (restart) {
      const { id: shiftId, branchId } = item.shift;
      added.push({ shiftId, branchId, from: restart, to: item.to });
    }
  }
  return { removed, added };
}
