import type { PresenceEvent, PresenceRow, PresenceShift, PresenceTimeline } from '@nawba/shared';
import { timelineBounds, type Figures } from '@/app/(app)/dashboard/presence/model';
import { isExcused } from '@/app/(app)/dashboard/presence/state';
import { HOUR, MINUTE, type Span } from '@/app/(app)/dashboard/presence/time-axis';
import { countPresence } from './control';

/** The figures the control room shows, for the company or one branch. */
export type RoomFigures = Pick<Figures, 'onSite' | 'expected' | 'late' | 'absent'>;

/** `late` is an arrival after the tolerance, on a shift of the replayed day. */
export type PunchKind = 'in' | 'late' | 'out';

/** A recorded event of the day, ready to replay. */
export interface Punch {
  id: string;
  at: number;
  type: PresenceEvent['type'];
  kind: PunchKind;
  name: string;
  branchId: string;
  branchName: string;
}

/** Figures in force from `at` until the next entry. */
interface Entry {
  at: number;
  figures: RoomFigures;
}

/** One recorded day, prepared once so that any instant is a simple lookup. */
export interface Replay {
  date: string;
  span: Span;
  /** Where the replay begins: shortly before the first movement. */
  opening: number;
  /** Oldest first. */
  punches: Punch[];
  /** False when nobody was planned and nobody came. */
  active: boolean;
  truncated: boolean;
  /** Most people on site in one branch, to scale the columns. */
  branchPeak: number;
  total: Entry[];
  branches: ReadonlyMap<string, Entry[]>;
}

/** What the records say at one instant. */
export interface ReplayState {
  /** Changes only when a figure of the company or of a branch may change. */
  step: number;
  total: RoomFigures;
  branches: ReadonlyMap<string, RoomFigures>;
}

/** Limits after which an open stay is no longer presumed; see `segments.ts`. */
const AFTER_SHIFT = 4 * HOUR;
const WITHOUT_SHIFT = 16 * HOUR;
const LEAD = 15 * MINUTE;
const NOBODY: RoomFigures = { onSite: 0, expected: 0, late: 0, absent: 0 };
const KEYS = ['onSite', 'expected', 'late', 'absent'] as const;

const ms = (iso: string) => Date.parse(iso);

const holidaysOf = ({ rows }: PresenceTimeline): ReadonlySet<string> =>
  new Set(
    rows.flatMap(({ shifts }) =>
      shifts.filter(({ status }) => status === 'off').map(({ date }) => date),
    ),
  );

/** A shift without what was recorded at `at` or later. */
function shiftKnownAt(
  shift: PresenceShift,
  at: number,
  excuse: 'off' | 'on_leave' | null,
): PresenceShift {
  if (shift.checkInAt && ms(shift.checkInAt) < at)
    return shift.checkOutAt && ms(shift.checkOutAt) >= at
      ? { ...shift, checkOutAt: null, earlyLeaveMinutes: 0 }
      : shift;
  if (isExcused(shift)) return shift;
  return {
    ...shift,
    checkInAt: null,
    checkOutAt: null,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    status: excuse ?? 'absent',
  };
}

function rowKnownAt(
  row: PresenceRow,
  at: number,
  date: string,
  holidays: ReadonlySet<string>,
): PresenceRow {
  const excuse = (shift: PresenceShift) => {
    if (holidays.has(shift.date)) return 'off' as const;
    return row.onLeave && shift.date === date ? ('on_leave' as const) : null;
  };
  return {
    ...row,
    events: row.events.filter(({ occurredAt }) => ms(occurredAt) < at),
    shifts: row.shifts.map((shift) => shiftKnownAt(shift, at, excuse(shift))),
  };
}

/** Every instant from which the figures of one person may differ. */
function turningPoints({ shifts, events }: PresenceRow): number[] {
  return [
    ...events.flatMap(({ type, occurredAt }) => {
      const after = ms(occurredAt) + 1;
      return type === 'check_in' ? [after, after + WITHOUT_SHIFT] : [after];
    }),
    ...shifts.flatMap(({ start, end, graceMinutes }) => [
      ms(start),
      ms(end),
      ms(start) + graceMinutes * MINUTE,
      ms(end) + AFTER_SHIFT + 1,
    ]),
  ];
}

type Change = { at: number; by: RoomFigures };

/** Changes of one person, each figure being given by the dashboard's own rules. */
function changesOf(
  row: PresenceRow,
  day: PresenceTimeline,
  span: Span,
  holidays: ReadonlySet<string>,
): Change[] {
  const points = new Set(turningPoints(row).filter((at) => at > span.start && at <= span.end));
  const changes: Change[] = [];
  let before = NOBODY;
  for (const at of [span.start, ...[...points].sort((a, b) => a - b)]) {
    const known = rowKnownAt(row, at, day.date, holidays);
    const after = countPresence({ ...day, readAt: new Date(at).toISOString() }, [known]);
    if (KEYS.every((key) => after[key] === before[key])) continue;
    changes.push({ at, by: combine(after, before, -1) });
    before = after;
  }
  return changes;
}

function combine(a: RoomFigures, b: RoomFigures, sign: 1 | -1): RoomFigures {
  return {
    onSite: a.onSite + sign * b.onSite,
    expected: a.expected + sign * b.expected,
    late: a.late + sign * b.late,
    absent: a.absent + sign * b.absent,
  };
}

function accumulate(changes: Change[], start: number): Entry[] {
  const entries: Entry[] = [{ at: start, figures: NOBODY }];
  for (const { at, by } of [...changes].sort((a, b) => a.at - b.at)) {
    const last = entries[entries.length - 1];
    const figures = combine(last.figures, by, 1);
    if (last.at === at) last.figures = figures;
    else entries.push({ at, figures });
  }
  return entries;
}

/** How a punch is shown: someone comes in, comes in late, or goes out. */
export function punchKind(row: PresenceRow, event: PresenceEvent, date: string): PunchKind {
  if (event.type === 'return' || event.type === 'break_end') return 'in';
  if (event.type !== 'check_in') return 'out';
  const late = row.shifts.some(
    (shift) =>
      shift.date === date &&
      shift.lateMinutes > 0 &&
      shift.checkInAt !== null &&
      ms(shift.checkInAt) === ms(event.occurredAt),
  );
  return late ? 'late' : 'in';
}

function listPunches({ rows, date }: PresenceTimeline, from: number, to: number): Punch[] {
  return rows
    .flatMap((row) =>
      row.events.map((event) => ({
        id: event.id,
        at: ms(event.occurredAt),
        type: event.type,
        kind: punchKind(row, event, date),
        name: row.employeeName,
        branchId: row.branchId,
        branchName: row.branchName,
      })),
    )
    .filter(({ at }) => at >= from && at <= to)
    .sort((a, b) => a.at - b.at);
}

/** The local day, prolonged by its night shifts, and never past the reading. */
function replaySpan(day: PresenceTimeline): Span {
  const start = ms(day.dayStart);
  const read = ms(day.readAt);
  let end = timelineBounds(day).end;
  for (const { occurredAt } of day.rows.flatMap(({ events }) => events))
    end = Math.max(end, ms(occurredAt) + LEAD);
  return { start, end: Math.max(start + MINUTE, Math.min(end, read)) };
}

function openingOf(day: PresenceTimeline, span: Span, punches: Punch[]): number {
  const starts = day.rows.flatMap(({ shifts }) =>
    shifts.filter(({ date }) => date === day.date).map(({ start }) => ms(start)),
  );
  const first = starts.reduce((a, b) => Math.min(a, b), punches[0]?.at ?? Infinity);
  if (!Number.isFinite(first)) return span.start;
  return Math.max(span.start, Math.min(span.end, first) - LEAD);
}

/** Prepare a day for replay. The figures come from the dashboard's rules only. */
export function buildReplay(day: PresenceTimeline): Replay {
  const span = replaySpan(day);
  const holidays = holidaysOf(day);
  const byBranch = new Map<string, Change[]>();
  for (const row of day.rows) {
    const changes = byBranch.get(row.branchId) ?? [];
    for (const change of changesOf(row, day, span, holidays)) changes.push(change);
    byBranch.set(row.branchId, changes);
  }
  const branches = new Map(
    [...byBranch].map(([id, changes]) => [id, accumulate(changes, span.start)]),
  );
  const punches = listPunches(day, span.start, span.end);
  let branchPeak = 0;
  for (const entries of branches.values())
    for (const { figures } of entries) branchPeak = Math.max(branchPeak, figures.onSite);
  return {
    date: day.date,
    span,
    opening: openingOf(day, span, punches),
    punches,
    active: punches.length > 0 || day.rows.some(({ shifts }) => shifts.length > 0),
    truncated: day.truncated,
    branchPeak,
    total: accumulate([...byBranch.values()].flat(), span.start),
    branches,
  };
}

/** Number of items whose instant is at or before `at`. */
function countUntil(items: readonly { at: number }[], at: number): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (items[middle].at <= at) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * State of the day at one instant. It depends on nothing else, so playing to an
 * instant and jumping to it give the same figures.
 */
export function replayState(replay: Replay, at: number): ReplayState {
  const read = (entries: Entry[]) =>
    entries[Math.max(0, countUntil(entries, at) - 1)].figures;
  return {
    step: countUntil(replay.total, at),
    total: read(replay.total),
    branches: new Map([...replay.branches].map(([id, entries]) => [id, read(entries)])),
  };
}

/** Number of punches already recorded at `at`, by the same rule as the figures. */
export const punchesUntil = (punches: readonly Punch[], at: number) => countUntil(punches, at - 1);
