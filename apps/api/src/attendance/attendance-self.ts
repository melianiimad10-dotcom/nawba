import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type {
  AttendanceEventDto,
  MyAttendanceDayDto,
  MyAttendanceStatsDto,
  SelfAttendanceEventInput,
  SelfAttendanceQuery,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { liveStatus } from './attendance-period';
import { calculateAttendance } from './attendance.calculator';
import {
  type EmployeeForAttendance,
  findAttendanceEmployee,
  findShiftAssignment,
  assignedShiftWindow,
  loadWindowEvents,
  organizationTimeZone,
  recalculateForEmployeeDate,
  resolveShiftDate,
  statusForEmployeeDay,
  toEventDto,
} from './attendance.records';
import {
  addDays,
  dateRangeInTimeZone,
  todayInTimeZone,
  weekdayInTimeZone,
} from './attendance.time';

type SelfSequenceState = {
  checkedIn: boolean;
  onBreak: boolean;
  onExit: boolean;
};

const STATE_TRANSITIONS: Record<string, (state: SelfSequenceState) => void> = {
  check_in: (s) => {
    s.checkedIn = true;
  },
  check_out: (s) => {
    s.checkedIn = false;
  },
  break_start: (s) => {
    s.onBreak = true;
  },
  break_end: (s) => {
    s.onBreak = false;
  },
  temporary_exit: (s) => {
    s.onExit = true;
  },
  return: (s) => {
    s.onExit = false;
  },
};

const SEQUENCE_GUARDS: Record<
  AttendanceEventDto['type'],
  { invalid: (s: SelfSequenceState) => boolean; message: string }
> = {
  check_in: {
    invalid: (s) => s.checkedIn,
    message: 'You are already checked in',
  },
  check_out: {
    invalid: (s) => !s.checkedIn,
    message: 'Check in before checking out',
  },
  break_start: {
    invalid: (s) => !s.checkedIn || s.onBreak,
    message: 'Cannot start a break now',
  },
  break_end: {
    invalid: (s) => !s.onBreak,
    message: 'No open break',
  },
  temporary_exit: {
    invalid: (s) => !s.checkedIn || s.onExit,
    message: 'Cannot start a temporary exit now',
  },
  return: {
    invalid: (s) => !s.onExit,
    message: 'No open temporary exit',
  },
};

/** Ensures the authenticated user maps to an active employee in the same organization. */
export async function requireSelfEmployee(
  prisma: PrismaService,
  user: AuthUser,
): Promise<EmployeeForAttendance> {
  if (!user.employeeId) {
    throw new ForbiddenException('Employee account is not linked');
  }
  const employee = await findAttendanceEmployee(prisma, user.employeeId);
  if (employee.organizationId !== user.organizationId) {
    throw new ForbiddenException('Employee access denied');
  }
  if (employee.status !== 'active') {
    throw new ForbiddenException('Employee account is not active');
  }
  return employee;
}

/** Rejects queued events whose recorded owner does not match the active session. */
export function assertSelfEventOwner(
  owner: SelfAttendanceEventInput['expectedOwner'],
  user: AuthUser,
): void {
  if (
    owner &&
    (owner.userId !== user.userId ||
      owner.organizationId !== user.organizationId ||
      owner.employeeId !== user.employeeId)
  ) {
    throw new ForbiddenException('Attendance belongs to a different account');
  }
}

/** Validates that a self-submitted timestamp is within the allowed clock window. */
export function assertSelfTimestampBounds(occurredAt: Date): void {
  const now = Date.now();
  if (occurredAt.getTime() > now + 5 * 60_000) {
    throw new BadRequestException('Attendance time cannot be in the future');
  }
  if (occurredAt.getTime() < now - 12 * 60 * 60_000) {
    throw new BadRequestException('Attendance time is too far in the past');
  }
}

/** Validates that a self-service attendance event follows valid check-in/break/exit state transitions. */
export function assertSelfEventSequence(
  type: AttendanceEventDto['type'],
  events: Array<{ type: string; occurredAt: Date }>,
  occurredAt: Date,
): void {
  const state: SelfSequenceState = {
    checkedIn: false,
    onBreak: false,
    onExit: false,
  };

  for (const event of events) {
    if (event.occurredAt.getTime() > occurredAt.getTime()) break;
    STATE_TRANSITIONS[event.type]?.(state);
  }

  const guard = SEQUENCE_GUARDS[type];
  if (guard?.invalid(state)) {
    throw new BadRequestException(guard.message);
  }
}

/** Looks up an idempotent receipt for a previously queued offline attendance event. */
export async function findSelfEventReceipt(
  prisma: PrismaService,
  employee: EmployeeForAttendance,
  input: SelfAttendanceEventInput,
  user: AuthUser,
  occurredAt: Date,
) {
  const event = await prisma.attendanceEvent.findUnique({
    where: {
      employeeId_type_occurredAt: {
        employeeId: employee.id,
        type: input.type,
        occurredAt,
      },
    },
  });
  if (
    !event ||
    event.organizationId !== user.organizationId ||
    event.createdByUserId !== user.userId ||
    event.source !== 'web' ||
    event.deviceId !== (input.deviceId ?? null)
  ) {
    return null;
  }
  const timezone = await organizationTimeZone(prisma, employee.organizationId);
  const date = await resolveShiftDate(prisma, employee.id, occurredAt, timezone);
  const session = await recalculateForEmployeeDate(
    prisma,
    employee,
    date,
    timezone,
  );
  return { event: toEventDto(event), session };
}

/** Loads calculated attendance details and raw events for a single employee day. */
export async function loadMyDay(
  prisma: PrismaService,
  employee: EmployeeForAttendance,
  date: string,
  timezone: string,
): Promise<MyAttendanceDayDto> {
  const assignment = await findShiftAssignment(prisma, employee.id, date);
  if (
    !assignment ||
    !assignment.shift.workingDays.includes(weekdayInTimeZone(date, timezone))
  ) {
    const range = dateRangeInTimeZone(date, timezone);
    const events = await prisma.attendanceEvent.findMany({
      where: {
        employeeId: employee.id,
        occurredAt: { gte: range.start, lte: range.end },
      },
      orderBy: { occurredAt: 'asc' },
    });
    return {
      date,
      status: 'off',
      checkInAt: null,
      checkOutAt: null,
      breakMinutes: 0,
      workedMinutes: 0,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      events: events.map(toEventDto),
    };
  }

  const window = assignedShiftWindow(date, assignment.shift, timezone);
  const events = await loadWindowEvents(prisma, employee.id, window);
  const calc = calculateAttendance(
    {
      start: window.start,
      end: window.end,
      graceMinutes: assignment.shift.graceMinutes,
    },
    events.map((event) => ({ type: event.type, occurredAt: event.occurredAt })),
  );

  return {
    date,
    status: liveStatus(
      await statusForEmployeeDay(prisma, employee, date, calc.status),
      window,
      new Date(),
    ),
    checkInAt: calc.checkInAt?.toISOString() ?? null,
    checkOutAt: calc.checkOutAt?.toISOString() ?? null,
    breakMinutes: calc.breakMinutes,
    workedMinutes: calc.workedMinutes,
    lateMinutes: calc.lateMinutes,
    earlyLeaveMinutes: calc.earlyLeaveMinutes,
    events: events.map(toEventDto),
  };
}

/** Validates the requested self-attendance date window and builds the date list. */
export function buildSelfDateList(
  query: SelfAttendanceQuery,
  today: string,
): string[] {
  const from = query.from ?? addDays(today, -13);
  const to = query.to ?? today;
  if (from > to) {
    throw new BadRequestException('Invalid date range');
  }
  const days =
    Math.round(
      (new Date(`${to}T00:00:00.000Z`).getTime() -
        new Date(`${from}T00:00:00.000Z`).getTime()) /
        86_400_000,
    ) + 1;
  if (days > 31) {
    throw new BadRequestException('Date range is too large');
  }
  const dates: string[] = [];
  for (let cur = from; cur <= to; cur = addDays(cur, 1)) {
    dates.push(cur);
  }
  return dates;
}

/** Aggregates summary counters from a list of daily self-attendance records. */
export function summarizeMyStats(
  days: MyAttendanceDayDto[],
  query: SelfAttendanceQuery,
): MyAttendanceStatsDto {
  return {
    from: days[0]?.date ?? query.from ?? '',
    to: days[days.length - 1]?.date ?? query.to ?? '',
    days: days.length,
    presentDays: days.filter(
      (day) => day.status === 'present' || day.status === 'late',
    ).length,
    lateDays: days.filter((day) => day.status === 'late').length,
    absentDays: days.filter((day) => day.status === 'absent').length,
    missingCheckoutDays: days.filter((day) => day.status === 'missing_checkout')
      .length,
    totalWorkedMinutes: days.reduce((sum, day) => sum + day.workedMinutes, 0),
    totalLateMinutes: days.reduce((sum, day) => sum + day.lateMinutes, 0),
    totalEarlyLeaveMinutes: days.reduce(
      (sum, day) => sum + day.earlyLeaveMinutes,
      0,
    ),
  };
}
