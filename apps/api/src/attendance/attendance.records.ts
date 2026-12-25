import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AttendanceEventDto, AttendanceSource } from '@nawba/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { settledStatus } from './attendance-period';
import { holidayDates } from './attendance.holidays';
import {
  attendanceEventWindow,
  attendanceEventRange,
  isWithinAttendanceWindow,
  calculateAttendance,
  type AttendanceCalculation,
} from './attendance.calculator';
import {
  addDays,
  shiftWindow,
  todayInTimeZone,
  weekdayInTimeZone,
} from './attendance.time';

/** Minimal employee projection required by attendance calculations. */
export type EmployeeForAttendance = {
  id: string;
  organizationId: string;
  branchId: string;
  fullName: string;
  employeeNumber: string;
  status: string;
  branch: { id: string; name: string };
};

/** Loads an employee with branch details or throws NotFoundException. */
export async function findAttendanceEmployee(
  prisma: PrismaService,
  id: string,
): Promise<EmployeeForAttendance> {
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: { branch: { select: { id: true, name: true } } },
  });
  if (!employee) {
    throw new NotFoundException('Employee not found');
  }
  return employee;
}

/** Resolves the organization's configured IANA timezone, defaulting to Africa/Algiers. */
export async function organizationTimeZone(
  prisma: Pick<Prisma.TransactionClient, 'organization'>,
  organizationId: string,
): Promise<string> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { timezone: true },
  });
  return organization?.timezone ?? 'Africa/Algiers';
}

/** Finds the shift assignment effective for an employee on the given YYYY-MM-DD date. */
export async function findShiftAssignment(
  prisma: PrismaService,
  employeeId: string,
  date: string,
) {
  const day = new Date(date);
  return prisma.shiftAssignment.findFirst({
    where: {
      employeeId,
      effectiveFrom: { lte: day },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: day } }],
    },
    include: { shift: true },
    orderBy: { effectiveFrom: 'desc' },
  });
}

/** Maps a timestamp to the matching shift date (including overnight shifts from the prior day). */
export async function resolveShiftDate(
  prisma: PrismaService,
  employeeId: string,
  occurredAt: Date,
  timezone: string,
): Promise<string> {
  const localDate = todayInTimeZone(timezone, occurredAt);
  const candidates = [localDate, addDays(localDate, -1)];
  const assignments = await Promise.all(
    candidates.map((date) => findShiftAssignment(prisma, employeeId, date)),
  );

  for (let i = 0; i < candidates.length; i += 1) {
    const assignment = assignments[i];
    if (!assignment) continue;
    const date = candidates[i];
    const window = assignedShiftWindow(date, assignment.shift, timezone);
    if (isWithinAttendanceWindow(window, occurredAt)) {
      return date;
    }
  }

  return localDate;
}

/** Returns the active shift window covering `at`, or null if outside working days/margins. */
export async function resolveShiftWindowInTimeZone(
  prisma: PrismaService,
  employeeId: string,
  at: Date,
  timezone: string,
): Promise<{ date: string; start: Date; end: Date } | null> {
  const localDate = todayInTimeZone(timezone, at);
  const candidates = [localDate, addDays(localDate, -1)];
  const assignments = await Promise.all(
    candidates.map((date) => findShiftAssignment(prisma, employeeId, date)),
  );

  for (let i = 0; i < candidates.length; i += 1) {
    const assignment = assignments[i];
    const date = candidates[i];
    if (
      !assignment ||
      !assignment.shift.workingDays.includes(weekdayInTimeZone(date, timezone))
    ) {
      continue;
    }
    const window = attendanceEventWindow(
      assignedShiftWindow(date, assignment.shift, timezone),
    );
    if (
      at.getTime() >= window.start.getTime() &&
      at.getTime() <= window.end.getTime()
    ) {
      return { date, start: window.start, end: window.end };
    }
  }

  return null;
}

/** Turns an `absent` status into a day off or a leave day when there is a reason. */
export async function statusForEmployeeDay(
  prisma: PrismaService,
  employee: EmployeeForAttendance,
  date: string,
  status: AttendanceCalculation['status'],
) {
  if (status !== 'absent') return status;
  const day = new Date(date);
  const [holidays, leave] = await Promise.all([
    holidayDates(prisma, employee.organizationId, date, date),
    prisma.leaveRequest.findFirst({
      where: {
        organizationId: employee.organizationId,
        employeeId: employee.id,
        status: 'approved',
        startDate: { lte: day },
        endDate: { gte: day },
      },
      select: { id: true },
    }),
  ]);
  return settledStatus(status, { holiday: holidays.has(date), onLeave: Boolean(leave) });
}

/** Persists a recalculated attendance session row for one employee and date. */
export async function upsertAttendanceSession(
  prisma: PrismaService,
  employee: EmployeeForAttendance,
  date: string,
  calculation: AttendanceCalculation,
) {
  const sessionDate = new Date(`${date}T00:00:00.000Z`);
  return prisma.attendanceSession.upsert({
    where: {
      employeeId_date: { employeeId: employee.id, date: sessionDate },
    },
    update: {
      checkInAt: calculation.checkInAt,
      checkOutAt: calculation.checkOutAt,
      breakMinutes: calculation.breakMinutes,
      workedMinutes: calculation.workedMinutes,
      lateMinutes: calculation.lateMinutes,
      earlyLeaveMinutes: calculation.earlyLeaveMinutes,
      status: calculation.status,
      calculatedAt: new Date(),
    },
    create: {
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      employeeId: employee.id,
      date: sessionDate,
      checkInAt: calculation.checkInAt,
      checkOutAt: calculation.checkOutAt,
      breakMinutes: calculation.breakMinutes,
      workedMinutes: calculation.workedMinutes,
      lateMinutes: calculation.lateMinutes,
      earlyLeaveMinutes: calculation.earlyLeaveMinutes,
      status: calculation.status,
    },
  });
}

/** Recomputes and stores the attendance session for an employee on a shift date. */
export async function recalculateForEmployeeDate(
  prisma: PrismaService,
  employee: EmployeeForAttendance,
  date: string,
  timezone: string,
) {
  const assignment = await findShiftAssignment(prisma, employee.id, date);
  if (
    !assignment ||
    !assignment.shift.workingDays.includes(weekdayInTimeZone(date, timezone))
  ) {
    return upsertAttendanceSession(prisma, employee, date, {
      status: 'off',
      checkInAt: null,
      checkOutAt: null,
      breakMinutes: 0,
      temporaryExitMinutes: 0,
      workedMinutes: 0,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
    });
  }

  const window = assignedShiftWindow(date, assignment.shift, timezone);
  const events = await loadWindowEvents(prisma, employee.id, window);
  const calculation = calculateAttendance(
    {
      start: window.start,
      end: window.end,
      graceMinutes: assignment.shift.graceMinutes,
    },
    events.map((event) => ({
      type: event.type,
      occurredAt: event.occurredAt,
    })),
  );
  const status = await statusForEmployeeDay(
    prisma,
    employee,
    date,
    calculation.status,
  );
  // A public holiday is stored as a day off. Leave is only applied when read.
  const session = await upsertAttendanceSession(
    prisma,
    employee,
    date,
    status === 'off' ? { ...calculation, status } : calculation,
  );
  return { ...session, status };
}

/** Converts a database AttendanceEvent record into its API DTO shape. */
export function toEventDto(event: {
  id: string;
  employeeId: string;
  type: string;
  source: string;
  occurredAt: Date;
  deviceId: string | null;
  reason: string | null;
}): AttendanceEventDto {
  return {
    id: event.id,
    employeeId: event.employeeId,
    type: event.type as AttendanceEventDto['type'],
    source: event.source as AttendanceSource,
    occurredAt: event.occurredAt.toISOString(),
    deviceId: event.deviceId ?? undefined,
    reason: event.reason ?? undefined,
  };
}

/** Event replay and daily totals must read the same chronological window. */
export function loadWindowEvents(
  prisma: PrismaService,
  employeeId: string,
  window: { start: Date; end: Date },
) {
  return prisma.attendanceEvent.findMany({
    where: { employeeId, occurredAt: attendanceEventRange(window) },
    orderBy: { occurredAt: 'asc' },
  });
}

/** Resolve the scheduled interval before applying any event margins. */
export function assignedShiftWindow(
  date: string,
  shift: { startMinute: number; endMinute: number },
  timezone: string,
) {
  return shiftWindow(date, shift.startMinute, shift.endMinute, timezone);
}
