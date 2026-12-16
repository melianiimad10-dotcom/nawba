import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import {
  DEMO_ACCOUNT_EMAIL,
  DEMO_EMPLOYEE_ID,
  DEMO_EMPLOYEES,
} from './seed-data';

/** Upserts the super-admin and demo employee login accounts. */
export async function seedUsers(
  prisma: PrismaClient,
  input: {
    organizationId: string;
    email: string;
    password: string;
    employeePassword: string;
    employees: Map<string, { id: string; branchId: string }>;
    roles: Map<string, string>;
    superAdminRoleId: string;
  },
) {
  const adminUser = await upsertAdminAccount(
    prisma,
    input.organizationId,
    input.email,
    input.password,
    input.superAdminRoleId,
  );
  const employeeRoleId = input.roles.get('employee');
  await upsertPrimaryEmployeeAccount(
    prisma,
    input.organizationId,
    input.employeePassword,
    input.employees,
    employeeRoleId,
  );
  await upsertDemoEmployeeAccount(
    prisma,
    input.organizationId,
    input.employeePassword,
    input.employees,
    employeeRoleId,
  );
  return adminUser;
}

async function upsertAdminAccount(
  prisma: PrismaClient,
  organizationId: string,
  email: string,
  password: string,
  superAdminRoleId: string,
) {
  const passwordHash = await hash(password, 12);
  const adminUser = await prisma.user.upsert({
    where: { email },
    update: {
      organizationId,
      fullName: 'Super Administrator',
      status: 'active',
      passwordHash,
    },
    create: {
      organizationId,
      email,
      passwordHash,
      fullName: 'Super Administrator',
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: { userId: adminUser.id, roleId: superAdminRoleId },
    },
    update: { organizationId },
    create: { userId: adminUser.id, roleId: superAdminRoleId, organizationId },
  });
  return adminUser;
}

async function upsertPrimaryEmployeeAccount(
  prisma: PrismaClient,
  organizationId: string,
  employeePassword: string,
  employees: Map<string, { id: string; branchId: string }>,
  employeeRoleId?: string,
) {
  const employeeEmail =
    process.env.SEED_EMPLOYEE_EMAIL || 'employee@example.com';
  const firstEmployee = DEMO_EMPLOYEES[0];
  const firstSaved = firstEmployee
    ? employees.get(firstEmployee.id)
    : undefined;
  if (!firstEmployee || !firstSaved || !employeeRoleId) return;

  const employeeHash = await hash(employeePassword, 12);
  const empUser = await prisma.user.upsert({
    where: { email: employeeEmail },
    update: {
      organizationId,
      branchId: firstSaved.branchId,
      employeeId: firstSaved.id,
      fullName: firstEmployee.name,
      status: 'active',
      passwordHash: employeeHash,
    },
    create: {
      organizationId,
      branchId: firstSaved.branchId,
      employeeId: firstSaved.id,
      email: employeeEmail,
      passwordHash: employeeHash,
      fullName: firstEmployee.name,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: empUser.id, roleId: employeeRoleId } },
    update: { organizationId },
    create: { userId: empUser.id, roleId: employeeRoleId, organizationId },
  });
  process.stdout.write(`Employee demo account: ${employeeEmail}\n`);
}

async function upsertDemoEmployeeAccount(
  prisma: PrismaClient,
  organizationId: string,
  employeePassword: string,
  employees: Map<string, { id: string; branchId: string }>,
  employeeRoleId?: string,
) {
  const demoEmployee = employees.get(DEMO_EMPLOYEE_ID);
  if (!demoEmployee || !employeeRoleId) {
    throw new Error('Demo employee or employee role was not created');
  }

  const accountHash = await hash(employeePassword, 12);
  const demoUser = await prisma.user.upsert({
    where: { email: DEMO_ACCOUNT_EMAIL },
    update: {
      organizationId,
      branchId: demoEmployee.branchId,
      employeeId: demoEmployee.id,
      fullName: 'Demo Employee',
      status: 'active',
      passwordHash: accountHash,
      tokenVersion: { increment: 1 },
      failedLoginAttempts: 0,
      lockedUntil: null,
      passwordChangedAt: new Date(),
    },
    create: {
      organizationId,
      branchId: demoEmployee.branchId,
      employeeId: demoEmployee.id,
      email: DEMO_ACCOUNT_EMAIL,
      passwordHash: accountHash,
      fullName: 'Demo Employee',
      status: 'active',
      passwordChangedAt: new Date(),
    },
  });
  await prisma.$transaction([
    prisma.userRole.deleteMany({ where: { userId: demoUser.id } }),
    prisma.userRole.create({
      data: {
        userId: demoUser.id,
        roleId: employeeRoleId,
        organizationId,
      },
    }),
  ]);
  process.stdout.write(`Demo employee account: ${DEMO_ACCOUNT_EMAIL}\n`);
}
