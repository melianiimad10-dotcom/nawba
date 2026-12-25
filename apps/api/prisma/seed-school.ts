import type { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { shiftWindow, todayInTimeZone } from '../src/attendance/attendance.time';
import { LESSON_MINUTES, lessonStart } from './school-hours';
import { TIME_ZONE } from './seed-data';
import { seedRolesAndPermissions } from './seed-people';

const SCHOOL_ID = '00000000-0000-0000-0000-000000000901';
const CAMPUS_ID = '00000000-0000-0000-0000-000000000902';
const LESSONS = 'Journée de cours';
const MINUTE_MS = 60_000;

/** Every name is invented. */
const CLASSES: { id: string; name: string; students: string[] }[] = [
  {
    id: '00000000-0000-0000-0000-000000000911',
    name: '1AM 1',
    students: [
      'Amine Belkacem', 'Sara Haddad', 'Lina Mansouri', 'Yacine Cherif', 'Nour Bensalem', 'Rayan Khelifi',
      'Ines Boudiaf', 'Adam Ziani', 'Malak Ferhat', 'Ilyes Touati', 'Aya Rahmani', 'Walid Saadi',
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000912',
    name: '1AM 2',
    students: [
      'Meriem Kaci', 'Anis Lounes', 'Hiba Mokrani', 'Samy Brahimi', 'Yasmine Aouad', 'Mehdi Slimani',
      'Dounia Hamidi', 'Karim Bouzid', 'Asma Djebbar', 'Nassim Guerra',
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000913',
    name: '2AM 1',
    students: [
      'Farah Benali', 'Zakaria Meziane', 'Selma Ouali', 'Riad Hamdani', 'Nadia Larbi', 'Bilal Cherfi',
      'Chaima Tebbal', 'Oussama Rezig', 'Lamia Yahi', 'Tarek Benamar',
    ],
  },
];
/** Places in the whole list. The others arrive on time. */
const MISSING = new Set([6, 13, 20, 27]);
const LATE = new Map([[3, 12], [16, 18]]);

async function seedPeople(prisma: PrismaClient): Promise<string[]> {
  const scope = { organizationId: SCHOOL_ID, branchId: CAMPUS_ID };
  await prisma.organization.upsert({
    where: { id: SCHOOL_ID },
    update: {},
    create: { id: SCHOOL_ID, name: 'Collège de démonstration', timezone: TIME_ZONE, language: 'fr', kind: 'school' },
  });
  await prisma.branch.upsert({
    where: { id: CAMPUS_ID },
    update: {},
    create: { id: CAMPUS_ID, organizationId: SCHOOL_ID, name: 'Collège de démonstration' },
  });
  const ids: string[] = [];
  for (const { id, name, students } of CLASSES) {
    await prisma.department.upsert({ where: { id }, update: {}, create: { id, name, ...scope } });
    for (const fullName of students) {
      const employeeNumber = `EL-${String(ids.length + 1).padStart(3, '0')}`;
      const student = await prisma.employee.upsert({
        where: { organizationId_employeeNumber: { organizationId: SCHOOL_ID, employeeNumber } },
        update: {},
        create: { ...scope, departmentId: id, employeeNumber, fullName, startDate: new Date('2026-09-06') },
      });
      ids.push(student.id);
    }
  }
  return ids;
}

async function seedDirector(prisma: PrismaClient, email: string, password: string): Promise<string> {
  const { roles } = await seedRolesAndPermissions(prisma, SCHOOL_ID);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing.id;
  const user = await prisma.user.create({
    data: {
      organizationId: SCHOOL_ID,
      email,
      passwordHash: await hash(password, 12),
      fullName: 'Direction (démonstration)',
      userRoles: { create: { roleId: roles.get('company_admin')!, organizationId: SCHOOL_ID } },
    },
  });
  return user.id;
}

/**
 * A fictional school beside the fictional company, to show the roll call.
 * Can run again: a day that has its lessons is left as it is.
 */
export async function seedSchool(prisma: PrismaClient, email: string, password: string): Promise<number> {
  const students = await seedPeople(prisma);
  const userId = await seedDirector(prisma, email, password);
  const now = new Date();
  const today = todayInTimeZone(TIME_ZONE, now);
  const day = new Date(today);
  const scope = { organizationId: SCHOOL_ID, branchId: CAMPUS_ID };
  if (await prisma.shift.findFirst({ where: { ...scope, effectiveFrom: day } })) return 0;

  const midnight = shiftWindow(today, 0, 60, TIME_ZONE).start.getTime();
  const startMinute = lessonStart(Math.floor((now.getTime() - midnight) / MINUTE_MS));
  const endMinute = Math.min(startMinute + LESSON_MINUTES, 24 * 60 - 1);
  const { start } = shiftWindow(today, startMinute, endMinute, TIME_ZONE);
  const arrivals = students
    .map((employeeId, place) => ({
      employeeId,
      missing: MISSING.has(place),
      occurredAt: new Date(start.getTime() + (LATE.get(place) ?? -2 - (place % 9)) * MINUTE_MS),
    }))
    .filter(({ missing, occurredAt }) => !missing && occurredAt <= now);
  return prisma.$transaction(async (tx) => {
    const only = { effectiveFrom: day, effectiveTo: day };
    const shift = await tx.shift.create({
      data: { ...scope, ...only, name: LESSONS, startMinute, endMinute, graceMinutes: 5, workingDays: [1, 2, 3, 4, 5, 6, 7] },
    });
    await tx.shiftAssignment.createMany({
      data: students.map((employeeId) => ({ ...scope, ...only, employeeId, shiftId: shift.id })),
    });
    const { count } = await tx.attendanceEvent.createMany({
      data: arrivals.map(({ employeeId, occurredAt }) => ({
        ...scope, employeeId, occurredAt, type: 'check_in' as const, source: 'kiosk' as const, createdByUserId: userId,
      })),
    });
    return count;
  });
}
