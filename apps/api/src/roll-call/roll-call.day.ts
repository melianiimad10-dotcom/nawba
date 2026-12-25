import type { Prisma } from '@prisma/client';
import { byEmployee } from '../attendance/attendance-period';
import { presenceOfDay } from '../attendance/attendance-presence';
import { holidayDates } from '../attendance/attendance.holidays';
import { organizationTimeZone } from '../attendance/attendance.records';
import { addDays, dateRangeInTimeZone, todayInTimeZone } from '../attendance/attendance.time';
import type { CalledDay, PersonDay } from './roll-call.rules';

export type Db = Prisma.TransactionClient;

/** A shift lasts up to 24 h, plus the margins around it. */
const REACH_MS = 28 * 3_600_000;

export interface OrganizationDay extends CalledDay {
  organizationId: string;
  timezone: string;
  today: string;
  now: Date;
  holidays: ReadonlySet<string>;
}

/** The requested day, or today, on the organization's own calendar. */
export async function organizationDay(
  db: Db,
  organizationId: string,
  requested?: string,
): Promise<OrganizationDay> {
  const now = new Date();
  const timezone = await organizationTimeZone(db, organizationId);
  const today = todayInTimeZone(timezone, now);
  const date = requested ?? today;
  return {
    organizationId,
    timezone,
    today,
    now,
    date,
    ...dateRangeInTimeZone(date, timezone),
    holidays: await holidayDates(db, organizationId, addDays(date, -1), date),
  };
}

/**
 * Reads what `presenceOfDay` needs, then lets it decide. The presence timeline
 * stops at 500 people; a school may have more, so nothing is cut here.
 */
export async function loadPersonDays(
  db: Db,
  day: OrganizationDay,
  employeeIds: string[],
  branchId?: string,
): Promise<(employeeId: string) => PersonDay> {
  const scope = { organizationId: day.organizationId, employeeId: { in: employeeIds } };
  const first = new Date(addDays(day.date, -1));
  const last = new Date(day.date);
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
        ...(branchId ? { branchId } : {}),
        occurredAt: {
          gte: new Date(day.start.getTime() - REACH_MS),
          lte: new Date(day.end.getTime() + REACH_MS),
        },
      },
      select: { id: true, employeeId: true, type: true, source: true, occurredAt: true },
      orderBy: { occurredAt: 'asc' },
    }),
  ]);
  const schedules = byEmployee(assignments);
  const absences = byEmployee(leaves);
  const punches = byEmployee(events);
  return (id) =>
    presenceOfDay(day, schedules.get(id) ?? [], absences.get(id) ?? [], punches.get(id) ?? []);
}

/** Arrivals and absence notes of one person are written one after the other. */
export async function lockPerson(tx: Db, employeeId: string): Promise<void> {
  const key = `roll_call:${employeeId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}
