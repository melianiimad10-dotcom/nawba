import type { PresenceRow, PresenceShift } from '@nawba/shared';
import type { Segment, SegmentKind } from './segments';
import { MINUTE } from './time-axis';

export type StateKey =
  | SegmentKind
  | 'before'
  | 'due'
  | 'missing'
  | 'absent'
  | 'left'
  | 'planned'
  | 'over'
  | 'leave'
  | 'off';

export interface RowState {
  key: StateKey;
  /** The instant that explains the state: arrival, exit or planned start. */
  at: number | null;
}

export type StateGroup = 'onSite' | 'paused' | 'missing' | 'unsure' | 'waiting' | 'left' | 'away';

export const GROUP_OF: Record<StateKey, StateGroup> = {
  present: 'onSite',
  overrun: 'onSite',
  break: 'paused',
  exit: 'paused',
  missing: 'missing',
  absent: 'missing',
  unknown: 'unsure',
  before: 'waiting',
  due: 'waiting',
  planned: 'waiting',
  left: 'left',
  over: 'left',
  leave: 'away',
  off: 'away',
};

/** Order used by filters and by the « state » sort: what needs attention first. */
export const GROUPS: StateGroup[] = [
  'missing',
  'unsure',
  'onSite',
  'paused',
  'waiting',
  'left',
  'away',
];

export const TONE_OF: Record<StateGroup, 'good' | 'warn' | 'bad' | 'info' | 'mute'> = {
  onSite: 'good',
  paused: 'info',
  missing: 'bad',
  unsure: 'warn',
  waiting: 'mute',
  left: 'mute',
  away: 'mute',
};

const ms = (iso: string) => Date.parse(iso);

/** Not expected: approved leave, or a public holiday without any punch. */
export const isExcused = ({ status }: Pick<PresenceShift, 'status'>) =>
  status === 'on_leave' || status === 'off';

const excusedState = ({ status }: PresenceShift): RowState => ({
  key: status === 'off' ? 'off' : 'leave',
  at: null,
});

/** State of a shift outside any recorded interval, once it has started. */
function duringShift(shift: PresenceShift, at: number): RowState {
  const start = ms(shift.start);
  const arrival = shift.checkInAt ? ms(shift.checkInAt) : null;
  if (isExcused(shift)) return excusedState(shift);
  if (arrival !== null && at >= arrival)
    return shift.checkOutAt
      ? { key: 'left', at: ms(shift.checkOutAt) }
      : { key: 'unknown', at: arrival };
  if (at >= ms(shift.end)) return { key: 'absent', at: start };
  const late = at >= start + shift.graceMinutes * MINUTE;
  return { key: late ? 'missing' : 'due', at: start };
}

function inFuture(shift: PresenceShift | undefined, at: number): RowState {
  if (!shift) return { key: 'off', at: null };
  const start = ms(shift.start);
  if (isExcused(shift)) return excusedState(shift);
  if (at < start) return { key: 'before', at: start };
  return at < ms(shift.end)
    ? { key: 'planned', at: start }
    : { key: 'over', at: ms(shift.end) };
}

/** Presence counts from the arrival, not from the end of the last break. */
function insideSince(segments: Segment[], inside: Segment): number {
  if (inside.kind !== 'present') return inside.start;
  let since = inside.start;
  for (const { start, end } of [...segments].reverse())
    if (end === since) since = start;
  return since;
}

/** What the records say about one person at one instant. `now` bounds what is known. */
export function stateAt(
  row: Pick<PresenceRow, 'shifts' | 'onLeave'>,
  segments: Segment[],
  at: number,
  now: number,
): RowState {
  const { shifts } = row;
  const current = shifts.filter(({ start }) => ms(start) <= at).at(-1);
  const next = shifts.find(({ start }) => ms(start) > at);
  if (at > now) return inFuture(current && at < ms(current.end) ? current : (next ?? current), at);
  const inside = segments.find(({ start, end }) => at >= start && (at < end || (at === end && end === now)));
  if (inside) return { key: inside.kind, at: insideSince(segments, inside) };
  if (current && (at < ms(current.end) || !next)) return duringShift(current, at);
  if (next)
    return isExcused(next)
      ? excusedState(next)
      : { key: 'before', at: ms(next.start) };
  if (row.onLeave) return { key: 'leave', at: null };
  const last = segments.filter(({ end }) => end <= at).at(-1);
  if (!last) return { key: 'off', at: null };
  return { key: last.kind === 'unknown' ? 'unknown' : 'left', at: last.end };
}
