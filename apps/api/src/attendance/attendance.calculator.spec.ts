import type { AttendanceEventType } from '@workforce/shared';
import {
  attendanceEventWindow,
  calculateAttendance,
  isWithinAttendanceWindow,
} from './attendance.calculator';

const shift = (
  start: string,
  end: string,
  graceMinutes = 0,
): { start: Date; end: Date; graceMinutes: number } => ({
  start: new Date(start),
  end: new Date(end),
  graceMinutes,
});

const event = (
  type: AttendanceEventType,
  time: string,
): { type: AttendanceEventType; occurredAt: Date } => ({
  type,
  occurredAt: new Date(time),
});

describe('calculateAttendance', () => {
  it('returns off when there is no shift', () => {
    expect(calculateAttendance(null, []).status).toBe('off');
  });

  it('returns absent when there is no check-in', () => {
    expect(
      calculateAttendance(
        shift('2026-11-08T08:00:00Z', '2026-11-08T17:00:00Z'),
        [],
      ).status,
    ).toBe('absent');
  });

  it('calculates a present day and subtracts breaks', () => {
    const result = calculateAttendance(
      shift('2026-11-08T08:00:00Z', '2026-11-08T17:00:00Z'),
      [
        event('check_in', '2026-11-08T08:00:00Z'),
        event('break_start', '2026-11-08T12:00:00Z'),
        event('break_end', '2026-11-08T13:00:00Z'),
        event('check_out', '2026-11-08T17:00:00Z'),
      ],
    );

    expect(result.status).toBe('present');
    expect(result.breakMinutes).toBe(60);
    expect(result.workedMinutes).toBe(480);
  });

  it('calculates lateness with a grace period', () => {
    const result = calculateAttendance(
      shift('2026-11-08T08:00:00Z', '2026-11-08T17:00:00Z', 10),
      [
        event('check_in', '2026-11-08T08:20:00Z'),
        event('check_out', '2026-11-08T17:00:00Z'),
      ],
    );

    expect(result.status).toBe('late');
    expect(result.lateMinutes).toBe(10);
  });

  it('marks a missing checkout', () => {
    const result = calculateAttendance(
      shift('2026-11-08T08:00:00Z', '2026-11-08T17:00:00Z'),
      [event('check_in', '2026-11-08T08:00:00Z')],
    );

    expect(result.status).toBe('missing_checkout');
    expect(result.workedMinutes).toBe(0);
  });

  it('handles overnight shifts', () => {
    const result = calculateAttendance(
      shift('2026-11-08T22:00:00Z', '2026-11-09T06:00:00Z', 10),
      [
        event('check_in', '2026-11-08T22:05:00Z'),
        event('check_out', '2026-11-09T05:55:00Z'),
      ],
    );

    expect(result.status).toBe('present');
    expect(result.workedMinutes).toBe(470);
  });

  it('subtracts temporary exits', () => {
    const result = calculateAttendance(
      shift('2026-11-08T08:00:00Z', '2026-11-08T17:00:00Z'),
      [
        event('check_in', '2026-11-08T08:00:00Z'),
        event('temporary_exit', '2026-11-08T10:00:00Z'),
        event('return', '2026-11-08T10:30:00Z'),
        event('check_out', '2026-11-08T17:00:00Z'),
      ],
    );

    expect(result.workedMinutes).toBe(510);
  });

  it('defines the attendance window with the shared margins', () => {
    const window = attendanceEventWindow(
      shift('2026-11-08T08:00:00Z', '2026-11-08T17:00:00Z'),
    );

    expect(window.start.toISOString()).toBe(
      '2026-11-08T06:00:00.000Z',
    );
    expect(window.end.toISOString()).toBe(
      '2026-11-08T21:00:00.000Z',
    );
  });

  it('checks whether a time is inside the attendance window', () => {
    const shiftWindow = shift(
      '2026-11-08T08:00:00Z',
      '2026-11-08T17:00:00Z',
    );

    expect(
      isWithinAttendanceWindow(
        shiftWindow,
        new Date('2026-11-08T05:59:59.000Z'),
      ),
    ).toBe(false);
    expect(
      isWithinAttendanceWindow(
        shiftWindow,
        new Date('2026-11-08T06:00:00.000Z'),
      ),
    ).toBe(true);
    expect(
      isWithinAttendanceWindow(
        shiftWindow,
        new Date('2026-11-08T21:00:00.000Z'),
      ),
    ).toBe(true);
    expect(
      isWithinAttendanceWindow(
        shiftWindow,
        new Date('2026-11-08T21:00:01.000Z'),
      ),
    ).toBe(false);
  });
});
