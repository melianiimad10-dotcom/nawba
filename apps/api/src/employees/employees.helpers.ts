import { readableEmployee } from '../common/auth/organization-records';
import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ListEmployeesQuery } from '@nawba/shared';
import {
  assertBranchAccess,
  canAccessAllBranches,
  canManageEmployees,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';

const profileFields = {
  fullName: true,
  email: true,
  phone: true,
  jobTitle: true,
  employmentType: true,
  status: true,
} satisfies Prisma.EmployeeSelect;

/** Public directory projection for employee list responses. */
export const EMPLOYEE_LIST_SELECT = {
  id: true,
  employeeNumber: true,
  ...profileFields,
  branch: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

/** Fields loaded before mutating or auditing a managed employee record. */
export const MANAGED_EMPLOYEE_SELECT = {
  id: true,
  organizationId: true,
  branchId: true,
  departmentId: true,
  ...profileFields,
  startDate: true,
} satisfies Prisma.EmployeeSelect;

/** Projected employee row returned by `requireManagedEmployee`. */
export type ManagedEmployee = Prisma.EmployeeGetPayload<{
  select: typeof MANAGED_EMPLOYEE_SELECT;
}>;

/** Ensures a department exists within the expected organization and branch. */
export async function requireDepartmentInBranch(
  prisma: PrismaService,
  departmentId: string,
  organizationId: string,
  branchId: string,
) {
  const department = await prisma.department.findUnique({
    where: { id: departmentId },
    select: { id: true, organizationId: true, branchId: true },
  });
  if (
    !department ||
    department.organizationId !== organizationId ||
    department.branchId !== branchId
  ) {
    throw new NotFoundException('Department not found');
  }
  return department;
}

/** Resolves the effective branch filter for listing the employee directory. */
export async function resolveDirectoryBranchScope(
  prisma: PrismaService,
  queryBranchId: string | undefined,
  user: AuthUser,
): Promise<string | undefined> {
  if (queryBranchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: queryBranchId },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }
    assertBranchAccess(user, branch.organizationId, branch.id);
    return queryBranchId;
  }
  if (!canAccessAllBranches(user)) {
    if (!user.branchId) {
      throw new ForbiddenException('Branch scope required');
    }
    return user.branchId;
  }
  return undefined;
}

/** Builds the Prisma where-clause for paginated employee directory queries. */
export function buildEmployeeWhere(
  organizationId: string,
  scopeBranchId: string | undefined,
  query: ListEmployeesQuery,
): Prisma.EmployeeWhereInput {
  return {
    organizationId,
    ...(scopeBranchId ? { branchId: scopeBranchId } : {}),
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' } },
            { employeeNumber: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

/** Loads an employee and enforces both management role and branch/org access. */
export async function requireManagedEmployee(
  db: Prisma.TransactionClient | PrismaService,
  id: string,
  user: AuthUser,
): Promise<ManagedEmployee> {
  if (!canManageEmployees(user)) {
    throw new ForbiddenException('Employee management denied');
  }
  const employee = await db.employee.findUnique({
    where: { id },
    select: MANAGED_EMPLOYEE_SELECT,
  });
  return readableEmployee(user, employee);
}
