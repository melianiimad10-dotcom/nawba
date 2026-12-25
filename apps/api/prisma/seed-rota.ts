import type { Prisma, PrismaClient } from '@prisma/client';
import {
  addDays,
  shiftWindow,
  todayInTimeZone,
  weekdayInTimeZone,
} from '../src/attendance/attendance.time';
import {
  BRANCH_ALGIERS_ID,
  ORGANIZATION_ID,
  SHIFT_NIGHT_ID,
  TIME_ZONE,
} from './seed-data';

/** Marks the fictional nights, so that they are created only once. */
const NIGHT_DEVICE = 'demo-nights';
const SUNDAY = 7;
const WORKED_NIGHTS = 5;
/** Weeks ago, and who worked nights then. Unequal on purpose. */
const PAST_NIGHTS: [weeksAgo: number, employeeId: string][] = [
  [7, '00000000-0000-0000-0000-000000000402'],
  [6, '00000000-0000-0000-0000-000000000401'],
  [5, '00000000-0000-0000-0000-000000000402'],
  [4, '00000000-0000-0000-0000-000000000404'],
  [3, '00000000-0000-0000-0000-000000000402'],
];

/** Past night weeks, to show an unfair history on the fairness page. */
export async function seedPastNights(
  prisma: PrismaClient,
  createdByUserId: string,
): Promise<number> {
  const [shift, existing] = await Promise.all([
    prisma.shift.findUniqueOrThrow({ where: { id: SHIFT_NIGHT_ID } }),
    prisma.attendanceEvent.count({
      where: { organizationId: ORGANIZATION_ID, deviceId: NIGHT_DEVICE },
    }),
  ]);
  if (existing > 0) return 0;
  const today = todayInTimeZone(TIME_ZONE);
  const sunday = addDays(today, -(weekdayInTimeZone(today, TIME_ZONE) % SUNDAY));
  const scope = { organizationId: ORGANIZATION_ID, branchId: BRANCH_ALGIERS_ID };
  const assignments: Prisma.ShiftAssignmentCreateManyInput[] = [];
  const events: Prisma.AttendanceEventCreateManyInput[] = [];
  for (const [weeksAgo, employeeId] of PAST_NIGHTS) {
    const first = addDays(sunday, -7 * weeksAgo);
    assignments.push({
      ...scope,
      employeeId,
      shiftId: shift.id,
      effectiveFrom: new Date(first),
      effectiveTo: new Date(addDays(first, 6)),
    });
    for (let night = 0; night < WORKED_NIGHTS; night += 1) {
      const window = shiftWindow(
        addDays(first, night),
        shift.startMinute,
        shift.endMinute,
        TIME_ZONE,
      );
      for (const [type, occurredAt] of [
        ['check_in', window.start],
        ['check_out', window.end],
      ] as const) {
        events.push({
          ...scope,
          employeeId,
          type,
          source: 'kiosk',
          deviceId: NIGHT_DEVICE,
          occurredAt,
          createdByUserId,
        });
      }
    }
  }
  const [, created] = await prisma.$transaction([
    prisma.shiftAssignment.createMany({ data: assignments, skipDuplicates: true }),
    prisma.attendanceEvent.createMany({ data: events }),
  ]);
  return created.count;
}
