import type { AttendanceStatus } from '@nawba/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { calculateAttendance } from './attendance.calculator';
import { dateRangeInTimeZone, shiftWindow, weekdayInTimeZone } from './attendance.time';

export function statusWithLeave(
  status: AttendanceStatus,
  onLeave: boolean,
): AttendanceStatus {
  return onLeave && status === 'absent' ? 'on_leave' : status;
}

function byEmployee<T extends { employeeId: string }>(rows: T[]) {
  const result = new Map<string, T[]>();
  for (const row of rows) {
    const group = result.get(row.employeeId);
    if (group) group.push(row);
    else result.set(row.employeeId, [row]);
  }
  return result;
}

// Load a whole reporting period once, including days without a stored session.
export async function loadAttendancePeriod(
  db: PrismaService,
  organizationId: string,
  employeeIds: string[],
  from: string,
  to: string,
  timezone: string,
  eventBranchId?: string,
) {
  const scope = { organizationId, employeeId: { in: employeeIds } };
  const first = new Date(from);
  const last = new Date(to);
  const start = dateRangeInTimeZone(from, timezone).start;
  const end = dateRangeInTimeZone(to, timezone).end;
  const [assignments, leaves, events] = await Promise.all([
    db.shiftAssignment.findMany({
      where: {
        ...scope,
        effectiveFrom: { lte: last },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
    db.leaveRequest.findMany({
      where: {
        ...scope,
        status: 'approved',
        startDate: { lte: last },
        endDate: { gte: first },
      },
      select: { employeeId: true, startDate: true, endDate: true },
    }),
    db.attendanceEvent.findMany({
      where: {
        ...scope,
        ...(eventBranchId ? { branchId: eventBranchId } : {}),
        occurredAt: {
          gte: new Date(start.getTime() - 2 * 3_600_000),
          lt: new Date(end.getTime() + 28 * 3_600_000),
        },
      },
      select: { employeeId: true, type: true, occurredAt: true },
      orderBy: { occurredAt: 'asc' },
    }),
  ]);
  const schedules = byEmployee(assignments);
  const absences = byEmployee(leaves);
  const punches = byEmployee(events);

  return function forDate(date: string) {
    const day = new Date(date);
    const weekday = weekdayInTimeZone(date, timezone);
    const windows = new Map<string, ReturnType<typeof shiftWindow>>();
    return function forEmployee(id: string) {
      const assignment = schedules
        .get(id)
        ?.find((a) => a.effectiveFrom <= day && (!a.effectiveTo || a.effectiveTo >= day));
      const shift = assignment?.shift;
      if (!shift || !shift.workingDays.includes(weekday)) {
        return { ...calculateAttendance(null, []), shiftEnd: null };
      }
      const window =
        windows.get(shift.id) ??
        shiftWindow(date, shift.startMinute, shift.endMinute, timezone);
      windows.set(shift.id, window);
      const calculation = calculateAttendance(
        { ...window, graceMinutes: shift.graceMinutes },
        punches.get(id) ?? [],
      );
      const onLeave =
        absences.get(id)?.some((r) => r.startDate <= day && r.endDate >= day) ?? false;
      return {
        ...calculation,
        status: statusWithLeave(calculation.status, onLeave),
        shiftEnd: window.end,
      };
    };
  };
}
