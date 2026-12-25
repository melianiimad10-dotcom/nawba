import type { AttendanceEventType, PresenceRow, PresenceShift } from '@nawba/shared';

/** Instant on 22 December 2026 in Algiers (UTC+1). Hours past 24 are the next day. */
export function local(time: string): number {
  const [hours, minutes = 0] = time.split(':').map(Number);
  return Date.UTC(2026, 11, 22, hours - 1, minutes);
}

export const iso = (time: string) => new Date(local(time)).toISOString();

export function shiftOf(change: Partial<PresenceShift> = {}): PresenceShift {
  return {
    date: '2026-12-22',
    start: iso('08'),
    end: iso('17'),
    graceMinutes: 10,
    checkInAt: null,
    checkOutAt: null,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    status: 'absent',
    ...change,
  };
}

export function rowOf(
  events: [AttendanceEventType, string][] = [],
  shifts: PresenceShift[] = [shiftOf()],
  change: Partial<PresenceRow> = {},
): PresenceRow {
  return {
    employeeId: 'e-1',
    employeeName: 'Test',
    employeeNumber: 'T-1',
    branchId: 'b-1',
    branchName: 'Main',
    onLeave: false,
    shifts,
    events: events.map(([type, time]) => ({
      id: `${type}@${time}`,
      type,
      source: 'qr',
      occurredAt: iso(time),
    })),
    ...change,
  };
}
