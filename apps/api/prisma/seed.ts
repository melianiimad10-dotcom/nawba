import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { DEMO_EMPLOYEES } from './seed-data';
import { seedSchool } from './seed-school';
import { seedPastNights } from './seed-rota';
import {
  seedEmployeesAndAssignments,
  seedOrgStructure,
  seedRecentAttendance,
  seedRolesAndPermissions,
  seedUsers,
} from './seed-records';

const prisma = new PrismaClient();

/** Seeds an explicit non-production environment with demo branches, employees, and events. */
async function main(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const allowDemoSeed = process.env.ALLOW_DEMO_SEED === 'true';
  if (isProduction || !allowDemoSeed) {
    throw new Error(
      'Refusing to seed demo data. Set NODE_ENV to a non-production value and ALLOW_DEMO_SEED=true.',
    );
  }

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  const organizationName =
    process.env.SEED_ORGANIZATION_NAME ?? 'Nawba';
  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required');
  }

  const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD;
  if (!employeePassword) {
    throw new Error(
      'SEED_EMPLOYEE_PASSWORD is required to seed the demo employee accounts',
    );
  }

  const organization = await seedOrgStructure(prisma, organizationName);
  const employees = await seedEmployeesAndAssignments(prisma, organization.id);
  const { roles, superAdminRoleId } = await seedRolesAndPermissions(
    prisma,
    organization.id,
  );
  const adminUser = await seedUsers(prisma, {
    organizationId: organization.id,
    email,
    password,
    employeePassword,
    employees,
    roles,
    superAdminRoleId,
  });
  const attendance = await seedRecentAttendance(prisma, adminUser.id);
  const nights = await seedPastNights(prisma, adminUser.id);

  process.stdout.write(
    `Seeded "${organization.name}" with ${DEMO_EMPLOYEES.length} demo employees.\n`,
  );
  process.stdout.write(
    `Historical attendance events: ${attendance.historyCount}.\n`,
  );
  process.stdout.write(
    `Attendance events: yesterday=${attendance.yesterdayCount}, today=${attendance.todayCount}.\n`,
  );
  process.stdout.write(`Past night events: ${nights}.\n`);
  process.stdout.write(`Super admin: ${email}\n`);
  const schoolEmail = process.env.SEED_SCHOOL_EMAIL || `ecole@${email.split('@')[1]}`;
  const pupils = await seedSchool(prisma, schoolEmail, password);
  process.stdout.write(`Demo school: ${schoolEmail}, same password as the administrator, arrivals today=${pupils}.\n`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
