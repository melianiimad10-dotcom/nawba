import type { Prisma } from '@prisma/client';
import { loadAttendancePeriod } from '../attendance/attendance-period';
import { organizationTimeZone } from '../attendance/attendance.records';

/**
 * Days already stored without an arrival follow the list of holidays, whether
 * a holiday was just added or removed. Leave stays an absence there: it is
 * only applied when a day is read.
 */
export async function refreshStoredDays(
  tx: Prisma.TransactionClient,
  organizationId: string,
  date: string,
): Promise<void> {
  const where = {
    organizationId,
    date: new Date(date),
    checkInAt: null,
    status: { in: ['absent', 'off'] },
  } satisfies Prisma.AttendanceSessionWhereInput;
  const stored = await tx.attendanceSession.findMany({
    where,
    select: { employeeId: true },
  });
  if (stored.length === 0) return;
  const ids = stored.map(({ employeeId }) => employeeId);
  const timezone = await organizationTimeZone(tx, organizationId);
  const period = await loadAttendancePeriod(tx, organizationId, ids, date, date, timezone);
  const statusOf = period(date);
  const off: string[] = [];
  const absent: string[] = [];
  for (const id of ids) {
    const { status } = statusOf(id);
    if (status === 'off') off.push(id);
    else if (status === 'absent' || status === 'on_leave') absent.push(id);
  }
  for (const [status, employeeIds] of [
    ['off', off],
    ['absent', absent],
  ] as const) {
    await tx.attendanceSession.updateMany({
      where: { ...where, employeeId: { in: employeeIds } },
      data: { status, calculatedAt: new Date() },
    });
  }
}
