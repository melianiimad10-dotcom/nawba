import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from './auth-user';
import { assertEmployeeReadAccess } from './access';

/** Ensures a branch exists within the expected organization. */
export async function requireBranchInOrganization(
  prisma: Pick<Prisma.TransactionClient, 'branch'>,
  branchId: string,
  organizationId: string,
) {
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: { id: true, organizationId: true },
  });
  if (!branch || branch.organizationId !== organizationId) {
    throw new NotFoundException('Branch not found');
  }
  return branch;
}

/** Preserve the feature-specific projection after checking ownership. */
export function readableEmployee<T extends { id: string; organizationId: string; branchId: string }>(
  user: AuthUser,
  employee: T | null,
): T {
  if (!employee) throw new NotFoundException('Employee not found');
  assertEmployeeReadAccess(user, employee);
  return employee;
}
