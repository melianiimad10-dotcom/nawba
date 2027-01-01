import type { PrismaService } from '../src/prisma/prisma.service';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
export const TIMEZONE = 'Africa/Algiers';
const toDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
export const SINCE = { effectiveFrom: toDate('2025-01-01') };
const MIDNIGHT = 1439;
export async function createSchool(app: INestApplication, prisma: PrismaService, organizationIds: string[]) {
  const { id: organizationId } = await prisma.organization.create({
    data: { name: 'Roll call test', timezone: TIMEZONE },
  });
  organizationIds.push(organizationId);
  const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
  const other = await prisma.branch.create({ data: { organizationId, name: 'Two' } });
  const scope = { organizationId, branchId: branch.id };
  const group = await prisma.department.create({ data: { ...scope, name: '1A' } });
  const newShift = (name: string, startMinute: number, endMinute: number, graceMinutes = 0) =>
    prisma.shift.create({
      data: { ...scope, ...SINCE, name, startMinute, endMinute, graceMinutes, workingDays: EVERY_DAY },
    });
  const person = async (fullName: string, shiftId?: string, departmentId?: string) => {
    const { id: employeeId } = await prisma.employee.create({
      data: { ...scope, departmentId, employeeNumber: fullName, fullName, startDate: SINCE.effectiveFrom },
    });
    if (shiftId) {
      await prisma.shiftAssignment.create({ data: { ...scope, ...SINCE, employeeId, shiftId } });
    }
    return employeeId;
  };
  const account = async (name: string, more: { branchId?: string; employeeId?: string } = {}) => {
    const role = await prisma.role.upsert({
      where: { organizationId_name: { organizationId, name } },
      create: { organizationId, name },
      update: {},
    });
    const user = await prisma.user.create({
      data: {
        organizationId,
        ...more,
        email: `roll-${randomUUID()}@example.test`,
        passwordHash: 'x',
        fullName: name,
        userRoles: { create: { roleId: role.id, organizationId } },
      },
    });
    const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
    return { Authorization: `Bearer ${token}` };
  };
  // Started at midnight, with a full day of grace: an arrival now is never late.
  const allDay = await newShift('All day', 0, MIDNIGHT, MIDNIGHT);
  const strict = await newShift('Strict', 0, MIDNIGHT);
  const evening = await newShift('Evening', MIDNIGHT - 1, MIDNIGHT);
  const people = {
    amine: await person('amine', allDay.id, group.id),
    basma: await person('basma', strict.id, group.id),
    chaima: await person('chaima', evening.id, group.id),
    djamel: await person('djamel'),
  };
  const elsewhere = await account('branch_manager', { branchId: other.id });
  return {
    ...scope,
    otherBranchId: other.id,
    groupId: group.id,
    allDayId: allDay.id,
    people,
    person,
    account,
    newShift,
    elsewhere,
    admin: await account('company_admin'),
    hr: await account('hr_manager'),
    accountant: await account('accountant'),
    employee: await account('employee', { branchId: branch.id, employeeId: people.amine }),
  };
}

const SEALED = ['audit_logs', 'attendance_ledger', 'attendance_events'];
export async function removeFixtures(prisma: PrismaService, organizationIds: string[]) {
  const where = { organizationId: { in: organizationIds } };

  await prisma.$transaction(async (tx) => {
    for (const table of SEALED) {
      await tx.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
    }
    await tx.auditLog.deleteMany({ where });
    await tx.attendanceLedger.deleteMany({ where });
    await tx.attendanceEvent.deleteMany({ where });
    for (const table of SEALED) {
      await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
    }
  });
  await prisma.absenceNote.deleteMany({ where });
  await prisma.publicHoliday.deleteMany({ where });
  await prisma.leaveRequest.deleteMany({ where });
  await prisma.leaveType.deleteMany({ where });
  await prisma.attendanceSession.deleteMany({ where });
  await prisma.shiftAssignment.deleteMany({ where });
  await prisma.shift.deleteMany({ where });
  await prisma.user.deleteMany({ where });
  await prisma.role.deleteMany({ where });
  await prisma.employee.deleteMany({ where });
  await prisma.department.deleteMany({ where });
  await prisma.branch.deleteMany({ where });
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
}
