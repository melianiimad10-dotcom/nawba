import type { Prisma } from '@prisma/client';
import type {
  PresenceEvent,
  PresenceQuery,
  PresenceRow,
  PresenceShift,
  PresenceTimeline,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { resolveDashboardScope } from './attendance-dashboard';
import { byEmployee, settledStatus } from './attendance-period';
import { calculateAttendance, isWithinAttendanceWindow } from './attendance.calculator';
import { holidayDates } from './attendance.holidays';
import { organizationTimeZone } from './attendance.records';
import {
  addDays,
  dateRangeInTimeZone,
  shiftWindow,
  todayInTimeZone,
  weekdayInTimeZone,
} from './attendance.time';

export const MAX_PRESENCE_EMPLOYEES = 500;
export const MAX_PRESENCE_EVENTS = 10_000;
/** A shift lasts up to 24 h, plus the margins around it. */
const REACH_MS = 28 * 3_600_000;

type Assignment = Prisma.ShiftAssignmentGetPayload<{ include: { shift: true } }>;
type StoredEvent = Omit<PresenceEvent, 'occurredAt'> & {
  employeeId: string;
  occurredAt: Date;
};
type Leave = { startDate: Date; endDate: Date };
type DatedWindow = {
  date: string;
  start: Date;
  end: Date;
  graceMinutes: number;
  onLeave: boolean;
  holiday: boolean;
};

interface Day {
  date: string;
  timezone: string;
  start: Date;
  end: Date;
  /** Public holidays among this day and the one before. */
  holidays: ReadonlySet<string>;
}

const covers = (leaves: Leave[], date: string) => {
  const day = new Date(date);
  return leaves.some((leave) => leave.startDate <= day && leave.endDate >= day);
};

/** Window planned on `date`, following the same rules as the dashboard. */
function plannedWindow(
  assignments: Assignment[],
  leaves: Leave[],
  date: string,
  { timezone, holidays }: Day,
): DatedWindow | null {
  const day = new Date(date);
  const shift = assignments.find(
    ({ effectiveFrom, effectiveTo }) =>
      effectiveFrom <= day && (!effectiveTo || effectiveTo >= day),
  )?.shift;
  if (!shift?.workingDays.includes(weekdayInTimeZone(date, timezone))) return null;
  return {
    date,
    ...shiftWindow(date, shift.startMinute, shift.endMinute, timezone),
    graceMinutes: shift.graceMinutes,
    onLeave: covers(leaves, date),
    holiday: holidays.has(date),
  };
}

/** The previous day matters when its shift, or its overtime, crosses midnight. */
function runsInto(
  previous: DatedWindow,
  today: DatedWindow | null,
  events: StoredEvent[],
  dayStart: Date,
): boolean {
  if (previous.end > dayStart) return true;
  const next = events.find(({ occurredAt }) => occurredAt >= dayStart);
  return (
    next !== undefined &&
    next.type !== 'check_in' &&
    isWithinAttendanceWindow(previous, next.occurredAt) &&
    !(today && isWithinAttendanceWindow(today, next.occurredAt))
  );
}

function toShift(window: DatedWindow, events: StoredEvent[]): PresenceShift {
  const result = calculateAttendance(window, events);
  return {
    date: window.date,
    start: window.start.toISOString(),
    end: window.end.toISOString(),
    graceMinutes: window.graceMinutes,
    checkInAt: result.checkInAt?.toISOString() ?? null,
    checkOutAt: result.checkOutAt?.toISOString() ?? null,
    lateMinutes: result.lateMinutes,
    earlyLeaveMinutes: result.earlyLeaveMinutes,
    status: settledStatus(result.status, window),
  };
}

/** Selects the shifts and events of one employee that belong to the day. */
export function presenceOfDay(
  day: Day,
  assignments: Assignment[],
  leaves: Leave[],
  events: StoredEvent[],
): Pick<PresenceRow, 'onLeave' | 'shifts' | 'events'> {
  const windowOn = (date: string) =>
    plannedWindow(assignments, leaves, date, day);
  const today = windowOn(day.date);
  const previous = windowOn(addDays(day.date, -1));
  const windows = [previous, today].filter(
    (window): window is DatedWindow =>
      window !== null &&
      (window !== previous || runsInto(window, today, events, day.start)),
  );
  const kept = events.filter(
    ({ occurredAt }) =>
      (occurredAt >= day.start && occurredAt < day.end) ||
      windows.some((window) => isWithinAttendanceWindow(window, occurredAt)),
  );
  return {
    onLeave: covers(leaves, day.date),
    shifts: windows.map((window) => toShift(window, events)),
    events: kept.map(({ id, type, source, occurredAt }) => ({
      id,
      type,
      source,
      occurredAt: occurredAt.toISOString(),
    })),
  };
}

/** Three bounded reads for the whole team, whatever its size. */
async function loadTeamDay(
  prisma: PrismaService,
  organizationId: string,
  employeeIds: string[],
  day: Day,
  branchId?: string,
) {
  const scope = { organizationId, employeeId: { in: employeeIds } };
  const first = new Date(addDays(day.date, -1));
  const last = new Date(day.date);
  return Promise.all([
    prisma.shiftAssignment.findMany({
      where: {
        ...scope,
        effectiveFrom: { lte: last },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
    prisma.leaveRequest.findMany({
      where: {
        ...scope,
        status: 'approved',
        startDate: { lte: last },
        endDate: { gte: first },
      },
      select: { employeeId: true, startDate: true, endDate: true },
    }),
    prisma.attendanceEvent.findMany({
      where: {
        ...scope,
        ...(branchId ? { branchId } : {}),
        occurredAt: {
          gte: new Date(day.start.getTime() - REACH_MS),
          lte: new Date(day.end.getTime() + REACH_MS),
        },
      },
      select: {
        id: true,
        employeeId: true,
        type: true,
        source: true,
        occurredAt: true,
      },
      // Newest first, so that a cut never hides what has just happened.
      orderBy: { occurredAt: 'desc' },
      take: MAX_PRESENCE_EVENTS + 1,
    }),
  ]);
}

/** Planned shifts and recorded events of one day, within the dashboard's scope. */
export async function buildPresenceTimeline(
  prisma: PrismaService,
  query: PresenceQuery,
  user: AuthUser,
): Promise<PresenceTimeline> {
  const { organizationId } = user;
  const scope = await resolveDashboardScope(prisma, query, user);
  const timezone = await organizationTimeZone(prisma, organizationId);
  const readAt = new Date();
  const date = query.date ?? todayInTimeZone(timezone, readAt);
  const day: Day = {
    date,
    timezone,
    ...dateRangeInTimeZone(date, timezone),
    holidays: await holidayDates(prisma, organizationId, addDays(date, -1), date),
  };
  const found = await prisma.employee.findMany({
    where: {
      organizationId,
      ...(scope.selfEmployeeId ? { id: scope.selfEmployeeId } : {}),
      ...(scope.branchId ? { branchId: scope.branchId } : {}),
    },
    select: {
      id: true,
      fullName: true,
      employeeNumber: true,
      branch: { select: { id: true, name: true } },
    },
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    take: MAX_PRESENCE_EMPLOYEES + 1,
  });
  const employees = found.slice(0, MAX_PRESENCE_EMPLOYEES);
  const [assignments, leaves, events] = await loadTeamDay(
    prisma,
    organizationId,
    employees.map(({ id }) => id),
    day,
    scope.branchId,
  );
  const schedules = byEmployee(assignments);
  const absences = byEmployee(leaves);
  const punches = byEmployee(events.slice(0, MAX_PRESENCE_EVENTS).reverse());
  return {
    date,
    timezone,
    dayStart: day.start.toISOString(),
    dayEnd: day.end.toISOString(),
    readAt: readAt.toISOString(),
    truncated:
      found.length > employees.length || events.length > MAX_PRESENCE_EVENTS,
    rows: employees.map(({ id, fullName, employeeNumber, branch }) => ({
      employeeId: id,
      employeeName: fullName,
      employeeNumber,
      branchId: branch.id,
      branchName: branch.name,
      ...presenceOfDay(
        day,
        schedules.get(id) ?? [],
        absences.get(id) ?? [],
        punches.get(id) ?? [],
      ),
    })),
  };
}
