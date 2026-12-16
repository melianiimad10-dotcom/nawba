import { readableEmployee, requireBranchInOrganization } from '../common/auth/organization-records';
import type { AuthUser } from '../common/auth/auth-user';
import {
  assertBranchAccess,
} from '../common/auth/access';
import type { PrismaService } from '../prisma/prisma.service';

export async function requireShiftBranch(
  prisma: PrismaService,
  branchId: string,
  organizationId: string,
  user: AuthUser,
) {
  const branch = await requireBranchInOrganization(prisma, branchId, organizationId);
  assertBranchAccess(user, organizationId, branch.id);
  return branch;
}

export async function requireShiftEmployee(
  prisma: PrismaService,
  employeeId: string,
  user: AuthUser,
) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      fullName: true,
      employeeNumber: true,
      organizationId: true,
      branchId: true,
      status: true,
    },
  });

  return readableEmployee(user, employee);
}
