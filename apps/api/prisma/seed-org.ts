import { PrismaClient } from '@prisma/client';
import {
  ALGIERS_POSITION,
  BRANCH_ALGIERS_ID,
  BRANCH_ORAN_ID,
  DEMO_CAMERAS,
  DEMO_SHIFT_START,
  DEPT_ADMIN_ID,
  DEPT_SALES_ID,
  DEPT_SUPPORT_ID,
  ORAN_POSITION,
  ORGANIZATION_ID,
  SHIFT_EVENING_ID,
  SHIFT_MORNING_ID,
  SHIFT_NIGHT_ID,
  SHIFT_WEEKEND_ID,
} from './seed-data';

/** Upserts the organization, branches, departments, shifts, and cameras. */
export async function seedOrgStructure(
  prisma: PrismaClient,
  organizationName: string,
) {
  const organization = await prisma.organization.upsert({
    where: { id: ORGANIZATION_ID },
    update: { name: organizationName },
    create: { id: ORGANIZATION_ID, name: organizationName },
  });

  const [branchAlgiers, branchOran] = await upsertBranches(
    prisma,
    organization.id,
  );
  await upsertDepartmentsAndShifts(
    prisma,
    organization.id,
    branchAlgiers.id,
    branchOran.id,
  );
  await seedCameras(prisma, organization.id);
  return organization;
}

/** Creates the missing demo cameras; one changed since is left as it is. */
async function seedCameras(prisma: PrismaClient, organizationId: string) {
  await prisma.camera.createMany({
    data: DEMO_CAMERAS.map((camera) => ({
      ...camera,
      organizationId,
      source: 'device' as const,
      noticePosted: true,
      enabled: true,
    })),
    skipDuplicates: true,
  });
}

async function upsertBranches(
  prisma: PrismaClient,
  organizationId: string,
) {
  return Promise.all([
    prisma.branch.upsert({
      where: { id: BRANCH_ALGIERS_ID },
      update: {
        name: 'فرع الجزائر العاصمة',
        address: 'الجزائر العاصمة',
        ...ALGIERS_POSITION,
      },
      create: {
        id: BRANCH_ALGIERS_ID,
        organizationId,
        name: 'فرع الجزائر العاصمة',
        address: 'الجزائر العاصمة',
        ...ALGIERS_POSITION,
      },
    }),
    prisma.branch.upsert({
      where: { id: BRANCH_ORAN_ID },
      update: { name: 'فرع وهران', address: 'وهران', ...ORAN_POSITION },
      create: {
        id: BRANCH_ORAN_ID,
        organizationId,
        name: 'فرع وهران',
        address: 'وهران',
        ...ORAN_POSITION,
      },
    }),
  ]);
}

async function upsertDepartmentsAndShifts(
  prisma: PrismaClient,
  organizationId: string,
  algiersBranchId: string,
  oranBranchId: string,
) {
  await Promise.all([
    prisma.department.upsert({
      where: { id: DEPT_ADMIN_ID },
      update: { name: 'الإدارة' },
      create: {
        id: DEPT_ADMIN_ID,
        organizationId,
        branchId: algiersBranchId,
        name: 'الإدارة',
      },
    }),
    prisma.department.upsert({
      where: { id: DEPT_SALES_ID },
      update: { name: 'المبيعات' },
      create: {
        id: DEPT_SALES_ID,
        organizationId,
        branchId: algiersBranchId,
        name: 'المبيعات',
      },
    }),
    prisma.department.upsert({
      where: { id: DEPT_SUPPORT_ID },
      update: { name: 'الدعم التقني' },
      create: {
        id: DEPT_SUPPORT_ID,
        organizationId,
        branchId: oranBranchId,
        name: 'الدعم التقني',
      },
    }),
    upsertShift(prisma, organizationId, algiersBranchId, {
      id: SHIFT_MORNING_ID,
      name: 'الوردية الصباحية',
      startMinute: 8 * 60,
      endMinute: 17 * 60,
      breakMinutes: 60,
    }),
    upsertShift(prisma, organizationId, oranBranchId, {
      id: SHIFT_EVENING_ID,
      name: 'الوردية المسائية',
      startMinute: 14 * 60,
      endMinute: 22 * 60,
      breakMinutes: 30,
    }),
    upsertShift(prisma, organizationId, algiersBranchId, {
      id: SHIFT_NIGHT_ID,
      name: 'وردية الليل',
      startMinute: 22 * 60,
      endMinute: 6 * 60,
      breakMinutes: 30,
      workingDays: [7, 1, 2, 3, 4],
    }),
    upsertShift(prisma, organizationId, algiersBranchId, {
      id: SHIFT_WEEKEND_ID,
      name: 'وردية نهاية الأسبوع',
      startMinute: 9 * 60,
      endMinute: 17 * 60,
      breakMinutes: 60,
      workingDays: [5, 6],
    }),
  ]);
}

function upsertShift(
  prisma: PrismaClient,
  organizationId: string,
  branchId: string,
  shift: {
    id: string;
    name: string;
    startMinute: number;
    endMinute: number;
    breakMinutes: number;
    workingDays?: number[];
  },
) {
  return prisma.shift.upsert({
    where: { id: shift.id },
    update: {
      name: shift.name,
      startMinute: shift.startMinute,
      endMinute: shift.endMinute,
      breakMinutes: shift.breakMinutes,
      graceMinutes: 10,
      workingDays: shift.workingDays ?? [1, 2, 3, 4, 5],
      overtimeEligible: true,
    },
    create: {
      id: shift.id,
      organizationId,
      branchId,
      name: shift.name,
      startMinute: shift.startMinute,
      endMinute: shift.endMinute,
      breakMinutes: shift.breakMinutes,
      graceMinutes: 10,
      workingDays: shift.workingDays ?? [1, 2, 3, 4, 5],
      overtimeEligible: true,
      effectiveFrom: DEMO_SHIFT_START,
    },
  });
}
