import type { PrismaService } from '../src/prisma/prisma.service';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
type Headers = { Authorization: string };
function accountFactory(app: INestApplication, prisma: PrismaService, organizationId: string) {
  const roles = new Map<string, string>();
  const account = async (
    role: string,
    fullName: string,
    link: { branchId?: string; employeeId?: string } = {},
  ) => {
    const roleId = roles.get(role) ?? (await prisma.role.create({ data: { organizationId, name: role } })).id;
    roles.set(role, roleId);
    const { id } = await prisma.user.create({
      data: {
        organizationId,
        ...link,
        email: `alert-${randomUUID()}@example.test`,
        passwordHash: 'x',
        fullName,
        userRoles: { create: { roleId, organizationId } },
      },
    });
    const token = await app.get(JwtService, { strict: false }).signAsync({ sub: id });
    return { userId: id, headers: { Authorization: `Bearer ${token}` } as Headers };
  };
  return account;
}

export async function createCompany(
  app: INestApplication,
  prisma: PrismaService,
  organizationIds: string[],
  TIME_ZONE: string,
) {
  const { id: organizationId } = await prisma.organization.create({
    data: { name: 'Alert test', timezone: TIME_ZONE },
  });
  organizationIds.push(organizationId);
  const place = (name: string, latitude: number, longitude: number) =>
    prisma.branch.create({ data: { organizationId, name, latitude, longitude } });
  const branch = await place('Algiers', 36.7538, 3.0588);
  const other = await place('Oran', 35.6971, -0.6308);
  const account = accountFactory(app, prisma, organizationId);
  const allDay = async (branchId: string) =>
    prisma.shift.create({
      data: {
        organizationId,
        branchId,
        name: 'All day',
        startMinute: 0,
        endMinute: 1439,
        workingDays: [1, 2, 3, 4, 5, 6, 7],
        effectiveFrom: new Date('2026-01-01'),
      },
    });
  const shifts = { [branch.id]: await allDay(branch.id), [other.id]: await allDay(other.id) };
  const person = async (fullName: string, role = 'employee', branchId = branch.id) => {
    const employee = await prisma.employee.create({
      data: {
        organizationId,
        branchId,
        fullName,
        employeeNumber: fullName,
        startDate: new Date('2026-01-01'),
      },
    });
    await prisma.shiftAssignment.create({
      data: {
        organizationId,
        branchId,
        employeeId: employee.id,
        shiftId: shifts[branchId].id,
        effectiveFrom: new Date('2026-01-01'),
      },
    });
    const link = { branchId, employeeId: employee.id };
    return { employeeId: employee.id, ...(await account(role, fullName, link)) };
  };
  return {
    organizationId,
    branchId: branch.id,
    otherId: other.id,
    amina: await person('Amina'),
    bilal: await person('Bilal'),
    carim: await person('Carim'),
    chief: await person('Chief', 'branch_manager'),
    dalia: await person('Dalia', 'employee', other.id),
    elsewhere: await account('branch_manager', 'Elsewhere', { branchId: other.id }),
    hr: await account('hr_manager', 'Human Resources'),
    accountant: await account('accountant', 'Accountant'),
  };
}
