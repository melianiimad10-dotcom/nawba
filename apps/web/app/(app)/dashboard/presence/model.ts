import type { PresenceRow, PresenceTimeline } from '@nawba/shared';
import { countAt, countOpen, peak, type Step } from './coverage';
import { buildMarks, buildSegments, type Mark, type Segment } from './segments';
import { GROUP_OF, GROUPS, isExcused, stateAt, type RowState, type StateGroup } from './state';
import { HOUR, MINUTE, type Span } from './time-axis';

/** One employee, ready to draw. */
export interface Lane {
  row: PresenceRow;
  segments: Segment[];
  marks: Mark[];
  odd: Set<string>;
  state: RowState;
}

export type SortKey = 'state' | 'arrival' | 'name';
export interface Selection {
  branch: string;
  group: StateGroup | '';
  sort: SortKey;
}

const ms = (iso: string) => Date.parse(iso);

export function buildLanes(rows: PresenceRow[], now: number): Lane[] {
  return rows.map((row) => {
    const { segments, odd } = buildSegments(row, now);
    return {
      row,
      segments,
      odd,
      marks: buildMarks(row.shifts, segments, now),
      state: stateAt(row, segments, now, now),
    };
  });
}

const arrival = ({ segments }: Lane) => segments[0]?.start ?? Infinity;
const rank = ({ state }: Lane) => GROUPS.indexOf(GROUP_OF[state.key]);

/** Applies the state filter and the order. Equal rows stay in name order. */
export function arrange(
  lanes: Lane[],
  { group, sort }: Pick<Selection, 'group' | 'sort'>,
  locale: string,
): Lane[] {
  const names = new Intl.Collator(locale);
  const byName = (a: Lane, b: Lane) =>
    names.compare(a.row.employeeName, b.row.employeeName);
  const compare = {
    name: () => 0,
    state: (a: Lane, b: Lane) => rank(a) - rank(b),
    arrival: (a: Lane, b: Lane) => {
      const [first, second] = [arrival(a), arrival(b)];
      return first === second ? 0 : first - second;
    },
  }[sort];
  return lanes
    .filter(({ state }) => !group || GROUP_OF[state.key] === group)
    .sort((a, b) => compare(a, b) || byName(a, b));
}

export interface Coverage {
  onSite: Step[];
  planned: Step[];
  peak: number;
}

/** People on site and people planned through the day. Leave and public holidays are not planned. */
export function buildCoverage(lanes: Lane[]): Coverage {
  const onSite = countOpen(
    lanes.flatMap(({ segments }) =>
      segments.filter(({ kind }) => kind === 'present' || kind === 'overrun'),
    ),
  );
  const planned = countOpen(
    lanes.flatMap(({ row }) =>
      row.shifts
        .filter((shift) => !isExcused(shift))
        .map(({ start, end }) => ({ start: ms(start), end: ms(end) })),
    ),
  );
  return { onSite, planned, peak: Math.max(peak(onSite), peak(planned)) };
}

export interface Figures {
  onSite: number;
  expected: number;
  paused: number;
  overrun: number;
  late: number;
  lateMinutes: number;
  absent: number;
  peakOnSite: number;
  peakPlanned: number;
}

/** Headline figures. Lateness and absence concern the shifts of `date` only. */
export function summarize(
  lanes: Lane[],
  coverage: Coverage,
  date: string,
  now: number,
): Figures {
  const today = lanes.flatMap(({ row }) => row.shifts.filter((shift) => shift.date === date));
  const late = today.filter(({ lateMinutes }) => lateMinutes > 0);
  const count = (test: (lane: Lane) => boolean) => lanes.filter(test).length;
  return {
    onSite: count(({ state }) => GROUP_OF[state.key] === 'onSite'),
    expected: countAt(coverage.planned, now),
    paused: count(({ state }) => GROUP_OF[state.key] === 'paused'),
    overrun: count(({ state }) => state.key === 'overrun'),
    late: late.length,
    lateMinutes: late.reduce((sum, shift) => sum + shift.lateMinutes, 0),
    absent: today.filter(
      ({ status, start, graceMinutes }) =>
        status === 'absent' && now >= ms(start) + graceMinutes * MINUTE,
    ).length,
    peakOnSite: peak(coverage.onSite),
    peakPlanned: peak(coverage.planned),
  };
}

/** Widest view: the day, plus the night shifts that start or end outside it. */
export function timelineBounds({ dayStart, dayEnd, rows }: PresenceTimeline): Span {
  let start = ms(dayStart);
  let end = ms(dayEnd);
  for (const shift of rows.flatMap(({ shifts }) => shifts)) {
    if (ms(shift.start) < start) start = Math.min(start, ms(shift.start) - HOUR);
    if (ms(shift.end) > end) end = Math.max(end, ms(shift.end) + HOUR);
  }
  return { start, end };
}

/** From an hour before the first planned start to an hour after the last end. */
export function workingHours({ date, dayStart, dayEnd, rows }: PresenceTimeline): Span {
  const [first, last] = [ms(dayStart), ms(dayEnd)];
  const planned = rows
    .flatMap(({ shifts }) => shifts)
    .filter((shift) => shift.date === date && ms(shift.end) <= last);
  if (planned.length === 0) return { start: first + 7 * HOUR, end: first + 19 * HOUR };
  return {
    start: Math.max(first, Math.min(...planned.map((shift) => ms(shift.start))) - HOUR),
    end: Math.min(last, Math.max(...planned.map((shift) => ms(shift.end))) + HOUR),
  };
}
