import type { PresenceEvent, PresenceRow, PresenceShift } from '@nawba/shared';
import { HOUR, MINUTE, type Span } from './time-axis';

/**
 * `overrun`: still inside after the planned end, without a check-out.
 * `unknown`: the recorded events do not say whether the person was there.
 */
export type SegmentKind = 'present' | 'overrun' | 'break' | 'exit' | 'unknown';
export interface Segment extends Span {
  kind: SegmentKind;
}

export type MarkKind = 'late' | 'early' | 'missing';
export interface Mark extends Span {
  kind: MarkKind;
}

/** The API accepts events up to 4 hours after a shift and 2 hours before it. */
const AFTER_SHIFT = 4 * HOUR;
const BEFORE_SHIFT = 2 * HOUR;
/** Someone who comes in without a planned shift is not presumed there longer. */
const WITHOUT_SHIFT = 16 * HOUR;
/** Length of the open end when nothing tells when the person left. */
const OPEN_END = HOUR;

type Inside = 'present' | 'break' | 'exit';
interface Stay {
  kind: Inside;
  since: number;
  plannedEnd: number | null;
  deadline: number;
}

const ms = (iso: string) => Date.parse(iso);

function shiftAround(shifts: PresenceShift[], at: number) {
  return shifts.find(
    ({ start, end }) =>
      at >= ms(start) - BEFORE_SHIFT && at <= ms(end) + AFTER_SHIFT,
  );
}

/** What an event means while the person is inside. */
function nextKind(current: Inside, type: PresenceEvent['type']): Inside | 'out' | null {
  if (type === 'check_out') return 'out';
  if (type === 'break_start') return current === 'break' ? null : 'break';
  if (type === 'temporary_exit') return current === 'exit' ? null : 'exit';
  return current === 'present' ? null : 'present';
}

const EXPECTED_END: Record<Inside, PresenceEvent['type'][]> = {
  present: ['check_out', 'break_start', 'temporary_exit'],
  break: ['break_end', 'check_out'],
  exit: ['return', 'check_out'],
};

/** Reads one employee's events in order and keeps what they prove. */
class DayReader {
  readonly segments: Segment[] = [];
  /** Events that do not follow from the one before. */
  readonly odd = new Set<string>();
  private stay: Stay | null = null;
  private left: { at: number; deadline: number } | null = null;

  constructor(private readonly shifts: PresenceShift[]) {}

  read(event: PresenceEvent): void {
    const at = ms(event.occurredAt);
    if (this.stay && at > this.stay.deadline) this.giveUp(this.stay);
    if (this.stay) this.move(this.stay, event, at);
    else this.enter(event, at);
  }

  private enter(event: PresenceEvent, at: number): void {
    if (event.type === 'check_in') {
      const shift = shiftAround(this.shifts, at);
      this.stay = {
        kind: 'present',
        since: at,
        plannedEnd: shift ? ms(shift.end) : null,
        deadline: shift ? ms(shift.end) + AFTER_SHIFT : at + WITHOUT_SHIFT,
      };
      return;
    }
    this.odd.add(event.id);
    // Two check-outs in a row: the time between them is contested.
    if (event.type === 'check_out' && this.left && at <= this.left.deadline) {
      this.push('unknown', this.left.at, at);
      this.left.at = at;
    }
  }

  private move(stay: Stay, event: PresenceEvent, at: number): void {
    const next = nextKind(stay.kind, event.type);
    if (!EXPECTED_END[stay.kind].includes(event.type)) this.odd.add(event.id);
    if (next === null) return;
    this.push(stay.kind, stay.since, at);
    if (next === 'out') {
      this.left = { at, deadline: stay.deadline };
      this.stay = null;
    } else this.stay = { ...stay, kind: next, since: at };
  }

  /** Too late for a check-out: only the last event is certain. */
  private giveUp({ since, plannedEnd }: Stay): void {
    const end = plannedEnd !== null && plannedEnd > since ? plannedEnd : since + OPEN_END;
    this.push('unknown', since, end);
    this.stay = null;
  }

  finish(now: number): void {
    const { stay } = this;
    if (!stay) return;
    if (now > stay.deadline) return this.giveUp(stay);
    const { kind, since, plannedEnd } = stay;
    if (kind !== 'present' || plannedEnd === null || now <= plannedEnd)
      return this.push(kind, since, now);
    this.push('present', since, plannedEnd);
    this.push('overrun', Math.max(since, plannedEnd), now);
  }

  private push(kind: SegmentKind, start: number, end: number): void {
    if (end > start) this.segments.push({ kind, start, end });
  }
}

/** Turns recorded events into intervals. Events after `now` are left out. */
export function buildSegments(
  row: Pick<PresenceRow, 'events' | 'shifts'>,
  now: number,
): { segments: Segment[]; odd: Set<string> } {
  const reader = new DayReader(row.shifts);
  for (const event of row.events)
    if (ms(event.occurredAt) <= now) reader.read(event);
  reader.finish(now);
  return { segments: reader.segments, odd: reader.odd };
}

/** Lateness, early leave and absence, with the minutes the API calculated. */
export function buildMarks(
  shifts: PresenceShift[],
  segments: Segment[],
  now: number,
): Mark[] {
  return shifts.flatMap((shift): Mark[] => {
    const marks: Mark[] = [];
    const end = ms(shift.end);
    if (shift.checkInAt && shift.lateMinutes > 0) {
      const arrival = ms(shift.checkInAt);
      marks.push({ kind: 'late', start: arrival - shift.lateMinutes * MINUTE, end: arrival });
    }
    const exit = shift.checkOutAt ? ms(shift.checkOutAt) : null;
    const cameBack = segments.some(({ start }) => exit !== null && start >= exit && start < end);
    if (exit !== null && shift.earlyLeaveMinutes > 0 && !cameBack)
      marks.push({ kind: 'early', start: end - shift.earlyLeaveMinutes * MINUTE, end });
    const due = ms(shift.start) + shift.graceMinutes * MINUTE;
    if (shift.status === 'absent' && now > due)
      marks.push({ kind: 'missing', start: due, end: Math.min(now, end) });
    return marks;
  });
}
