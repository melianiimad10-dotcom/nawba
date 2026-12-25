import type { AttendanceEventType, AttendanceStatus } from '@nawba/shared';

export interface ShiftWindowLike {
  start: Date;
  end: Date;
  graceMinutes: number;
}

export interface AttendanceEventLike {
  type: AttendanceEventType;
  occurredAt: Date;
}

export interface AttendanceCalculation {
  checkInAt: Date | null;
  checkOutAt: Date | null;
  breakMinutes: number;
  temporaryExitMinutes: number;
  workedMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  status: Exclude<AttendanceStatus, 'on_leave' | 'scheduled' | 'working'>;
}

export const EARLY_WINDOW_MINUTES = 120;
export const LATE_WINDOW_MINUTES = 240;

export interface AttendanceEventWindow {
  start: Date;
  end: Date;
}

/**
 * The interval in which events may belong to a shift. Attendance
 * calculation and QR next-action selection must use the same rule.
 */
export function attendanceEventWindow(
  shift: Pick<ShiftWindowLike, 'start' | 'end'>,
): AttendanceEventWindow {
  return {
    start: new Date(
      shift.start.getTime() - EARLY_WINDOW_MINUTES * 60_000,
    ),
    end: new Date(
      shift.end.getTime() + LATE_WINDOW_MINUTES * 60_000,
    ),
  };
}

/**
 * Include both boundary instants. QR admission and event filtering must
 * agree when a scan falls exactly on the early or late cutoff.
 */
export function isWithinAttendanceWindow(
  shift: Pick<ShiftWindowLike, 'start' | 'end'>,
  at: Date,
): boolean {
  const window = attendanceEventWindow(shift);
  return (
    at.getTime() >= window.start.getTime() &&
    at.getTime() <= window.end.getTime()
  );
}

/** Computes worked minutes, breaks, lateness, and session status for one shift window. */
export function calculateAttendance(
  shift: ShiftWindowLike | null,
  events: AttendanceEventLike[],
): AttendanceCalculation {
  if (!shift) return emptyCalculation('off');

  const window = attendanceEventWindow(shift);
  const windowStart = window.start.getTime();
  const windowEnd = window.end.getTime();
  const relevant = events
    .filter((event) => {
      const time = event.occurredAt.getTime();
      return time >= windowStart && time <= windowEnd;
    })
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

  const checkIn = relevant.find((event) => event.type === 'check_in') ?? null;
  if (!checkIn) return emptyCalculation('absent');

  const checkOut =
    [...relevant]
      .reverse()
      .find(
        (event) =>
          event.type === 'check_out' &&
          event.occurredAt.getTime() >= checkIn.occurredAt.getTime(),
      ) ?? null;

  const breakMinutes = sumPairedDurations(relevant, 'break_start', 'break_end');
  const temporaryExitMinutes = sumPairedDurations(
    relevant,
    'temporary_exit',
    'return',
  );
  const lateMinutes = Math.max(
    0,
    Math.round((checkIn.occurredAt.getTime() - shift.start.getTime()) / 60_000) -
      shift.graceMinutes,
  );

  if (!checkOut) {
    return {
      checkInAt: checkIn.occurredAt,
      checkOutAt: null,
      breakMinutes,
      temporaryExitMinutes,
      workedMinutes: 0,
      lateMinutes,
      earlyLeaveMinutes: 0,
      status: 'missing_checkout',
    };
  }
  return buildCompletedCalculation(
    shift,
    checkIn.occurredAt,
    checkOut.occurredAt,
    breakMinutes,
    temporaryExitMinutes,
    lateMinutes,
  );
}

/**
 * Once both punches exist, subtract completed pauses from elapsed time.
 * Clamp the result at zero because overlapping or inconsistent pairs
 * must never generate negative worked time.
 */
function buildCompletedCalculation(
  shift: ShiftWindowLike,
  checkInAt: Date,
  checkOutAt: Date,
  breakMinutes: number,
  temporaryExitMinutes: number,
  lateMinutes: number,
): AttendanceCalculation {
  const presenceMinutes = Math.max(
    0,
    Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60_000),
  );
  const workedMinutes = Math.max(
    0,
    presenceMinutes - breakMinutes - temporaryExitMinutes,
  );
  const earlyLeaveMinutes = Math.max(
    0,
    Math.round((shift.end.getTime() - checkOutAt.getTime()) / 60_000),
  );

  return {
    checkInAt,
    checkOutAt,
    breakMinutes,
    temporaryExitMinutes,
    workedMinutes,
    lateMinutes,
    earlyLeaveMinutes,
    status:
      workedMinutes === 0
        ? 'incomplete'
        : lateMinutes > 0
          ? 'late'
          : 'present',
  };
}

/**
 * Walk events in chronological order. A repeated opening replaces the
 * previous one, and a closing event consumes at most one opening.
 * An unclosed interval contributes no guessed duration.
 */
function sumPairedDurations(
  events: AttendanceEventLike[],
  startType: AttendanceEventType,
  endType: AttendanceEventType,
): number {
  let total = 0;
  let start: Date | null = null;

  for (const event of events) {
    if (event.type === startType) {
      start = event.occurredAt;
    } else if (event.type === endType && start) {
      total += Math.max(
        0,
        Math.round((event.occurredAt.getTime() - start.getTime()) / 60_000),
      );
      start = null;
    }
  }

  return total;
}

/**
 * A day off and an absence share the same empty measurements. Keep the
 * status supplied by the caller so reporting can distinguish them.
 */
function emptyCalculation(status: AttendanceCalculation['status']): AttendanceCalculation {
  return {
    checkInAt: null,
    checkOutAt: null,
    breakMinutes: 0,
    temporaryExitMinutes: 0,
    workedMinutes: 0,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    status,
  };
}

/** Match database bounds to the inclusive window used by the calculator. */
export function attendanceEventRange(shift: AttendanceEventWindow) {
  const { start, end } = attendanceEventWindow(shift);
  return { gte: start, lte: end };
}
