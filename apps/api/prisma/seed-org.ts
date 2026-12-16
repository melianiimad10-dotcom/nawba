import { PrismaClient } from '@prisma/client';
import {
  BRANCH_ALGIERS_ID,
  BRANCH_ORAN_ID,
  DEMO_SHIFT_START,
  DEPT_ADMIN_ID,
  DEPT_SALES_ID,
  DEPT_SUPPORT_ID,
  ORGANIZATION_ID,
  SHIFT_EVENING_ID,
  SHIFT_MORNING_ID,
} from './seed-data';

/** Upserts the organization, branches, departments, and default shifts. */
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
  return organization;
}

async function upsertBranches(
  prisma: PrismaClient,
  organizationId: string,
) {
  return Promise.all([
    prisma.branch.upsert({
      where: { id: BRANCH_ALGIERS_ID },
      update: { name: 'فرع الجزائر العاصمة', address: 'الجزائر العاصمة' },
      create: {
        id: BRANCH_ALGIERS_ID,
        organizationId,
        name: 'فرع الجزائر العاصمة',
        address: 'الجزائر العاصمة',
      },
    }),
    prisma.branch.upsert({
      where: { id: BRANCH_ORAN_ID },
      update: { name: 'فرع وهران', address: 'وهران' },
      create: {
        id: BRANCH_ORAN_ID,
        organizationId,
        name: 'فرع وهران',
        address: 'وهران',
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
      workingDays: [1, 2, 3, 4, 5],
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
      workingDays: [1, 2, 3, 4, 5],
      overtimeEligible: true,
      effectiveFrom: DEMO_SHIFT_START,
    },
  });
}
