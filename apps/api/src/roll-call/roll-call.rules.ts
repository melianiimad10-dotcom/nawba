import type { PresenceRow, PresenceShift, RollCallState } from '@nawba/shared';
import { attendanceEventWindow } from '../attendance/attendance.calculator';

/** What the presence rules say about one person and one day. */
export type PersonDay = Pick<PresenceRow, 'onLeave' | 'shifts' | 'events'>;

export interface CalledDay {
  date: string;
  start: Date;
  end: Date;
}

/** `since`: an arrival recorded after this instant already counts for the shift. */
export type Marking = { kind: 'already' | 'closed' } | { kind: 'open'; since: Date };

const shiftOf = ({ shifts }: PersonDay, date: string) =>
  shifts.find((shift) => shift.date === date);

/** First arrival of the calendar day, for somebody who was not expected. */
function firstArrival({ events }: PersonDay, { start, end }: CalledDay): string | null {
  const arrival = events.find(({ type, occurredAt }) => {
    const at = new Date(occurredAt);
    return type === 'check_in' && at >= start && at < end;
  });
  return arrival?.occurredAt ?? null;
}

/**
 * Reads the state decided by the attendance rules, without deciding it again.
 * The clock only separates "not there yet" from "missing". Somebody who came
 * without being expected stays `off`, with an arrival time.
 */
export function rollCallState(
  person: PersonDay,
  day: CalledDay,
  now: Date,
): { state: RollCallState; arrivedAt: string | null } {
  const shift = shiftOf(person, day.date);
  if (!shift) {
    return {
      state: person.onLeave ? 'on_leave' : 'off',
      arrivedAt: firstArrival(person, day),
    };
  }
  if (shift.checkInAt) {
    return { state: shift.lateMinutes > 0 ? 'late' : 'present', arrivedAt: shift.checkInAt };
  }
  if (shift.status === 'off' || shift.status === 'on_leave') {
    return { state: shift.status, arrivedAt: null };
  }
  return { state: now < new Date(shift.start) ? 'waiting' : 'missing', arrivedAt: null };
}

const windowOf = ({ start, end }: PresenceShift) => ({
  start: new Date(start),
  end: new Date(end),
});

/**
 * May an arrival be recorded now? Only while it would count: from the moment
 * the attendance rules accept a punch until the end of the shift. A night shift
 * started the day before is still running after midnight.
 */
export function markingOf(person: PersonDay, day: CalledDay, now: Date): Marking {
  const today = shiftOf(person, day.date);
  if (today?.checkInAt) return { kind: 'already' };
  for (const shift of person.shifts) {
    const window = windowOf(shift);
    const { start: since } = attendanceEventWindow(window);
    if (now < since || now > window.end) continue;
    if (!shift.checkInAt) return { kind: 'open', since };
    if (!shift.checkOutAt) return { kind: 'already' };
  }
  if (today) return { kind: 'closed' };
  return firstArrival(person, day) ? { kind: 'already' } : { kind: 'open', since: day.start };
}
