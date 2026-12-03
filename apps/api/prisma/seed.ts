import 'dotenv/config';
import { PrismaClient, type AttendanceEventType } from '@prisma/client';
import { hash } from 'bcryptjs';
import {
  addDays,
  shiftWindow,
  todayInTimeZone,
  weekdayInTimeZone,
} from '../src/attendance/attendance.time';

const prisma = new PrismaClient();

const ORGANIZATION_ID = '00000000-0000-0000-0000-000000000001';
const BRANCH_ALGIERS_ID = '00000000-0000-0000-0000-000000000101';
const BRANCH_ORAN_ID = '00000000-0000-0000-0000-000000000102';
const DEPT_ADMIN_ID = '00000000-0000-0000-0000-000000000201';
const DEPT_SALES_ID = '00000000-0000-0000-0000-000000000202';
const DEPT_SUPPORT_ID = '00000000-0000-0000-0000-000000000203';
const SHIFT_MORNING_ID = '00000000-0000-0000-0000-000000000301';
const SHIFT_EVENING_ID = '00000000-0000-0000-0000-000000000302';
const DEMO_EMPLOYEE_ID = '00000000-0000-0000-0000-000000000407';
const DEMO_ACCOUNT_EMAIL = 'employee.demo@example.test';

const DEMO_SHIFT_START = new Date('2026-01-01T00:00:00.000Z');
const TIME_ZONE = 'Africa/Algiers';

type AttendancePattern =
  'present' | 'late' | 'absent' | 'temp_exit' | 'missing_checkout';

type DemoEmployee = {
  id: string;
  number: string;
  name: string;
  branchId: string;
  departmentId: string;
  jobTitle: string;
  startDate: string;
  shiftId: string;
  pattern: AttendancePattern;
};

const DEMO_EMPLOYEES: DemoEmployee[] = [
  {
    id: '00000000-0000-0000-0000-000000000401',
    number: 'SM-001',
    name: 'أمين بوزيد',
    branchId: BRANCH_ALGIERS_ID,
    departmentId: DEPT_ADMIN_ID,
    jobTitle: 'مدير العمليات',
    startDate: '2023-03-01',
    shiftId: SHIFT_MORNING_ID,
    pattern: 'present',
  },
  {
    id: '00000000-0000-0000-0000-000000000402',
    number: 'SM-002',
    name: 'سارة مرابط',
    branchId: BRANCH_ALGIERS_ID,
    departmentId: DEPT_SALES_ID,
    jobTitle: 'مسؤولة مبيعات',
    startDate: '2024-01-15',
    shiftId: SHIFT_MORNING_ID,
    pattern: 'late',
  },
  {
    id: '00000000-0000-0000-0000-000000000403',
    number: 'SM-003',
    name: 'يوسف حداد',
    branchId: BRANCH_ALGIERS_ID,
    departmentId: DEPT_ADMIN_ID,
    jobTitle: 'محاسب',
    startDate: '2023-09-10',
    shiftId: SHIFT_MORNING_ID,
    pattern: 'absent',
  },
  {
    id: '00000000-0000-0000-0000-000000000404',
    number: 'SM-004',
    name: 'لينة بلقاسم',
    branchId: BRANCH_ALGIERS_ID,
    departmentId: DEPT_SALES_ID,
    jobTitle: 'تقنية دعم',
    startDate: '2024-06-01',
    shiftId: SHIFT_MORNING_ID,
    pattern: 'temp_exit',
  },
  {
    id: '00000000-0000-0000-0000-000000000405',
    number: 'SM-005',
    name: 'كريم شريف',
    branchId: BRANCH_ORAN_ID,
    departmentId: DEPT_SUPPORT_ID,
    jobTitle: 'مسؤول مستودع',
    startDate: '2022-11-20',
    shiftId: SHIFT_EVENING_ID,
    pattern: 'present',
  },
  {
    id: '00000000-0000-0000-0000-000000000406',
    number: 'SM-006',
    name: 'نادية عمراني',
    branchId: BRANCH_ORAN_ID,
    departmentId: DEPT_SUPPORT_ID,
    jobTitle: 'منسقة موارد بشرية',
    startDate: '2024-02-05',
    shiftId: SHIFT_EVENING_ID,
    pattern: 'missing_checkout',
  },
  {
    id: DEMO_EMPLOYEE_ID,
    number: 'SM-007',
    name: 'Demo Employee',
    branchId: BRANCH_ALGIERS_ID,
    departmentId: DEPT_SALES_ID,
    jobTitle: 'Demo Employee',
    startDate: '2025-01-06',
    shiftId: SHIFT_MORNING_ID,
    pattern: 'present',
  },
];

function buildEventTimes(
  shift: { start: Date; end: Date; breakMinutes: number },
  pattern: AttendancePattern,
): Array<{ type: AttendanceEventType; occurredAt: Date }> {
  if (pattern === 'absent') {
    return [];
  }

  const minute = 60_000;
  const at = (minutes: number) =>
    new Date(shift.start.getTime() + minutes * minute);

  const checkInOffset = pattern === 'late' ? 25 : 3;
  const events: Array<{
    type: AttendanceEventType;
    occurredAt: Date;
  }> = [{ type: 'check_in', occurredAt: at(checkInOffset) }];

  if (pattern === 'missing_checkout') {
    return events;
  }

  const breakStart = at(240);
  events.push({ type: 'break_start', occurredAt: breakStart });
  events.push({
    type: 'break_end',
    occurredAt: new Date(breakStart.getTime() + shift.breakMinutes * minute),
  });

  if (pattern === 'temp_exit') {
    events.push({ type: 'temporary_exit', occurredAt: at(150) });
    events.push({ type: 'return', occurredAt: at(170) });
  }

  events.push({
    type: 'check_out',
    occurredAt: new Date(shift.end.getTime() - 2 * minute),
  });

  return events.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
}

async function seedAttendanceDay(
  date: string,
  createdByUserId: string,
  now: Date,
): Promise<number> {
  let created = 0;

  for (const employee of DEMO_EMPLOYEES) {
    const shift = await prisma.shift.findUnique({
      where: { id: employee.shiftId },
    });
    if (!shift) {
      continue;
    }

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

    if (events.length === 0) {
      continue;
    }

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
    created += result.count;
  }

  return created;
}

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
  const demoPassword = process.env.DEMO_EMPLOYEE_PASSWORD;
  // Validate before writes so missing demo credentials cannot leave a partial seed.
  if (!demoPassword || demoPassword.length < 12) {
    throw new Error(
      'DEMO_EMPLOYEE_PASSWORD must contain at least 12 characters',
    );
  }
  const organizationName =
    process.env.SEED_ORGANIZATION_NAME ?? 'Solution Maxi';

  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required');
  }

  const organization = await prisma.organization.upsert({
    where: { id: ORGANIZATION_ID },
    update: { name: organizationName },
    create: { id: ORGANIZATION_ID, name: organizationName },
  });

  const branchAlgiers = await prisma.branch.upsert({
    where: { id: BRANCH_ALGIERS_ID },
    update: {
      name: 'فرع الجزائر العاصمة',
      address: 'الجزائر العاصمة',
    },
    create: {
      id: BRANCH_ALGIERS_ID,
      organizationId: organization.id,
      name: 'فرع الجزائر العاصمة',
      address: 'الجزائر العاصمة',
    },
  });

  const branchOran = await prisma.branch.upsert({
    where: { id: BRANCH_ORAN_ID },
    update: { name: 'فرع وهران', address: 'وهران' },
    create: {
      id: BRANCH_ORAN_ID,
      organizationId: organization.id,
      name: 'فرع وهران',
      address: 'وهران',
    },
  });

  const adminDepartment = await prisma.department.upsert({
    where: { id: DEPT_ADMIN_ID },
    update: { name: 'الإدارة' },
    create: {
      id: DEPT_ADMIN_ID,
      organizationId: organization.id,
      branchId: branchAlgiers.id,
      name: 'الإدارة',
    },
  });

  const salesDepartment = await prisma.department.upsert({
    where: { id: DEPT_SALES_ID },
    update: { name: 'المبيعات' },
    create: {
      id: DEPT_SALES_ID,
      organizationId: organization.id,
      branchId: branchAlgiers.id,
      name: 'المبيعات',
    },
  });

  const supportDepartment = await prisma.department.upsert({
    where: { id: DEPT_SUPPORT_ID },
    update: { name: 'الدعم التقني' },
    create: {
      id: DEPT_SUPPORT_ID,
      organizationId: organization.id,
      branchId: branchOran.id,
      name: 'الدعم التقني',
    },
  });

  const morningShift = await prisma.shift.upsert({
    where: { id: SHIFT_MORNING_ID },
    update: {
      name: 'الوردية الصباحية',
      startMinute: 8 * 60,
      endMinute: 17 * 60,
      breakMinutes: 60,
      graceMinutes: 10,
      workingDays: [1, 2, 3, 4, 5],
      overtimeEligible: true,
    },
    create: {
      id: SHIFT_MORNING_ID,
      organizationId: organization.id,
      branchId: branchAlgiers.id,
      name: 'الوردية الصباحية',
      startMinute: 8 * 60,
      endMinute: 17 * 60,
      breakMinutes: 60,
      graceMinutes: 10,
      workingDays: [1, 2, 3, 4, 5],
      overtimeEligible: true,
      effectiveFrom: DEMO_SHIFT_START,
    },
  });

  const eveningShift = await prisma.shift.upsert({
    where: { id: SHIFT_EVENING_ID },
    update: {
      name: 'الوردية المسائية',
      startMinute: 14 * 60,
      endMinute: 22 * 60,
      breakMinutes: 30,
      graceMinutes: 10,
      workingDays: [1, 2, 3, 4, 5],
      overtimeEligible: true,
    },
    create: {
      id: SHIFT_EVENING_ID,
      organizationId: organization.id,
      branchId: branchOran.id,
      name: 'الوردية المسائية',
      startMinute: 14 * 60,
      endMinute: 22 * 60,
      breakMinutes: 30,
      graceMinutes: 10,
      workingDays: [1, 2, 3, 4, 5],
      overtimeEligible: true,
      effectiveFrom: DEMO_SHIFT_START,
    },
  });

  void adminDepartment;
  void salesDepartment;
  void supportDepartment;
  void morningShift;
  void eveningShift;

  const employees = new Map<string, { id: string; branchId: string }>();

  for (const employee of DEMO_EMPLOYEES) {
    const saved = await prisma.employee.upsert({
      where: {
        organizationId_employeeNumber: {
          organizationId: organization.id,
          employeeNumber: employee.number,
        },
      },
      update: {
        fullName: employee.name,
        branchId: employee.branchId,
        departmentId: employee.departmentId,
        jobTitle: employee.jobTitle,
        startDate: new Date(employee.startDate),
        status: 'active',
      },
      create: {
        id: employee.id,
        organizationId: organization.id,
        branchId: employee.branchId,
        departmentId: employee.departmentId,
        employeeNumber: employee.number,
        fullName: employee.name,
        jobTitle: employee.jobTitle,
        employmentType: 'full_time',
        status: 'active',
        startDate: new Date(employee.startDate),
      },
    });
    employees.set(employee.id, {
      id: saved.id,
      branchId: saved.branchId,
    });

    await prisma.shiftAssignment.upsert({
      where: {
        employeeId_shiftId_effectiveFrom: {
          employeeId: saved.id,
          shiftId: employee.shiftId,
          effectiveFrom: DEMO_SHIFT_START,
        },
      },
      update: {
        organizationId: organization.id,
        branchId: employee.branchId,
        effectiveTo: null,
      },
      create: {
        organizationId: organization.id,
        branchId: employee.branchId,
        employeeId: saved.id,
        shiftId: employee.shiftId,
        effectiveFrom: DEMO_SHIFT_START,
      },
    });
  }

  const roleNames = [
    'super_admin',
    'company_admin',
    'branch_manager',
    'hr_manager',
    'accountant',
    'employee',
  ] as const;

  const roles = new Map<string, string>();

  for (const name of roleNames) {
    const role = await prisma.role.upsert({
      where: {
        organizationId_name: {
          organizationId: organization.id,
          name,
        },
      },
      update: {},
      create: {
        organizationId: organization.id,
        name,
        description: `${name} role`,
      },
    });
    roles.set(name, role.id);
  }

  const permissions = [
    ['organizations:manage', 'Manage organizations'],
    ['branches:manage', 'Manage branches'],
    ['departments:manage', 'Manage departments'],
    ['employees:manage', 'Manage employees'],
    ['employees:read', 'Read employees'],
    ['attendance:manage', 'Manage attendance'],
    ['attendance:read', 'Read attendance'],
    ['audit:read', 'Read audit logs'],
  ] as const;

  const superAdminRoleId = roles.get('super_admin');
  if (!superAdminRoleId) {
    throw new Error('super_admin role was not created');
  }

  for (const [code, description] of permissions) {
    const permission = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description },
    });

    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: superAdminRoleId,
          permissionId: permission.id,
        },
      },
      update: {},
      create: {
        roleId: superAdminRoleId,
        permissionId: permission.id,
      },
    });
  }

  const passwordHash = await hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      organizationId: organization.id,
      fullName: 'Super Administrator',
      status: 'active',
      passwordHash,
    },
    create: {
      organizationId: organization.id,
      email,
      passwordHash,
      fullName: 'Super Administrator',
    },
  });

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: user.id,
        roleId: superAdminRoleId,
      },
    },
    update: {
      organizationId: organization.id,
    },
    create: {
      userId: user.id,
      roleId: superAdminRoleId,
      organizationId: organization.id,
    },
  });

  const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD;
  const employeeEmail =
    process.env.SEED_EMPLOYEE_EMAIL || 'employee@example.com';
  const firstEmployee = DEMO_EMPLOYEES[0];
  const firstSaved = firstEmployee
    ? employees.get(firstEmployee.id)
    : undefined;
  const employeeRoleId = roles.get('employee');

  if (employeePassword && firstEmployee && firstSaved && employeeRoleId) {
    const employeePasswordHash = await hash(employeePassword, 12);
    const employeeUser = await prisma.user.upsert({
      where: { email: employeeEmail },
      update: {
        organizationId: organization.id,
        branchId: firstSaved.branchId,
        employeeId: firstSaved.id,
        fullName: firstEmployee.name,
        status: 'active',
        passwordHash: employeePasswordHash,
      },
      create: {
        organizationId: organization.id,
        branchId: firstSaved.branchId,
        employeeId: firstSaved.id,
        email: employeeEmail,
        passwordHash: employeePasswordHash,
        fullName: firstEmployee.name,
      },
    });

    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: employeeUser.id,
          roleId: employeeRoleId,
        },
      },
      update: {
        organizationId: organization.id,
      },
      create: {
        userId: employeeUser.id,
        roleId: employeeRoleId,
        organizationId: organization.id,
      },
    });

    console.log(`Employee demo account: ${employeeEmail}`);
  }

  const demoEmployee = employees.get(DEMO_EMPLOYEE_ID);
  const demoEmployeeRoleId = roles.get('employee');

  if (!demoEmployee || !demoEmployeeRoleId) {
    throw new Error('Demo employee or employee role was not created');
  }

  const demoPasswordHash = await hash(demoPassword, 12);
  const demoUser = await prisma.user.upsert({
    where: { email: DEMO_ACCOUNT_EMAIL },
    update: {
      organizationId: organization.id,
      branchId: demoEmployee.branchId,
      employeeId: demoEmployee.id,
      fullName: 'Demo Employee',
      status: 'active',
      passwordHash: demoPasswordHash,
      tokenVersion: { increment: 1 },
      failedLoginAttempts: 0,
      lockedUntil: null,
      passwordChangedAt: new Date(),
    },
    create: {
      organizationId: organization.id,
      branchId: demoEmployee.branchId,
      employeeId: demoEmployee.id,
      email: DEMO_ACCOUNT_EMAIL,
      passwordHash: demoPasswordHash,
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
        roleId: demoEmployeeRoleId,
        organizationId: organization.id,
      },
    }),
  ]);

  console.log(`Demo employee account: ${DEMO_ACCOUNT_EMAIL}`);

  const today = todayInTimeZone(TIME_ZONE);
  const yesterday = addDays(today, -1);
  const now = new Date();
  const yesterdayCount = await seedAttendanceDay(yesterday, user.id, now);
  const todayCount = await seedAttendanceDay(today, user.id, now);

  let historyCount = 0;
  for (let offset = 2; offset <= 6; offset += 1) {
    const date = addDays(today, -offset);
    if (weekdayInTimeZone(date, TIME_ZONE) <= 5) {
      historyCount += await seedAttendanceDay(date, user.id, now);
    }
  }

  console.log(
    `Seeded "${organization.name}" with ${DEMO_EMPLOYEES.length} demo employees.`,
  );
  console.log(`Historical attendance events: ${historyCount}.`);
  console.log(
    `Attendance events: yesterday=${yesterdayCount}, today=${todayCount}.`,
  );
  console.log(`Super admin: ${email}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
