import { PrismaClient } from '@prisma/client';
import {
  addDays,
  shiftWindow,
  todayInTimeZone,
  weekdayInTimeZone,
} from '../src/attendance/attendance.time';
import {
  buildEventTimes,
  DEMO_EMPLOYEES,
  ORGANIZATION_ID,
  SHIFT_EVENING_ID,
  SHIFT_MORNING_ID,
  TIME_ZONE,
} from './seed-data';

/** Seeds synthetic attendance events for one calendar day across all demo employees. */
export async function seedAttendanceDay(
  prisma: PrismaClient,
  date: string,
  createdByUserId: string,
  now: Date,
): Promise<number> {
  const shifts = await prisma.shift.findMany({
    where: { id: { in: [SHIFT_MORNING_ID, SHIFT_EVENING_ID] } },
  });
  const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));

  const counts = await Promise.all(
    DEMO_EMPLOYEES.map(async (employee) => {
      const shift = shiftById.get(employee.shiftId);
      if (!shift) return 0;
      const window = shiftWindow(
        date,
        shift.startMinute,
        shift.endMinute,
        TIME_ZONE,
      );
      const events = buildEventTimes(
        {
          start: window.start,
          end: window.end,
          breakMinutes: shift.breakMinutes,
        },
        employee.pattern,
      ).filter((event) => event.occurredAt.getTime() <= now.getTime());
      if (events.length === 0) return 0;
      const result = await prisma.attendanceEvent.createMany({
        data: events.map((event) => ({
          organizationId: ORGANIZATION_ID,
          branchId: employee.branchId,
          employeeId: employee.id,
          type: event.type,
          source: 'kiosk',
          occurredAt: event.occurredAt,
          createdByUserId,
        })),
        skipDuplicates: true,
      });
      return result.count;
    }),
  );
  return counts.reduce((sum, count) => sum + count, 0);
}

/** Seeds today, yesterday, and the past working week of attendance events. */
export async function seedRecentAttendance(
  prisma: PrismaClient,
  createdByUserId: string,
) {
  const today = todayInTimeZone(TIME_ZONE);
  const yesterday = addDays(today, -1);
  const now = new Date();
  const historyDates = [2, 3, 4, 5, 6]
    .map((offset) => addDays(today, -offset))
    .filter((date) => weekdayInTimeZone(date, TIME_ZONE) <= 5);

  const [yesterdayCount, todayCount, historyCounts] = await Promise.all([
    seedAttendanceDay(prisma, yesterday, createdByUserId, now),
    seedAttendanceDay(prisma, today, createdByUserId, now),
    Promise.all(
      historyDates.map((date) =>
        seedAttendanceDay(prisma, date, createdByUserId, now),
      ),
    ),
  ]);

  return {
    yesterdayCount,
    todayCount,
    historyCount: historyCounts.reduce((sum, count) => sum + count, 0),
  };
}
