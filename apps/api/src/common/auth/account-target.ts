import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { assertOrganizationAccess, resolveAccessScope } from './access';
import type { AuthUser } from './auth-user';

// All account administration and reset redemption take this same row lock.
// Read the roles after acquiring it so a concurrent promotion is visible.
export async function lockAccount(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${id}::uuid FOR UPDATE`;
}

export async function requireAccountTarget(
  tx: Prisma.TransactionClient,
  id: string,
  actor: AuthUser,
) {
  await lockAccount(tx, id);
  const target = await tx.user.findUnique({
    where: { id },
    select: {
      id: true,
      organizationId: true,
      employeeId: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });
  if (!target) throw new NotFoundException('User not found');

  assertOrganizationAccess(actor, target.organizationId);
  const isSuperAdmin = target.userRoles.some(({ role }) => role.name === 'super_admin');
  if (isSuperAdmin && resolveAccessScope(actor) !== 'global') {
    throw new ForbiddenException('Only a super administrator can manage this account');
  }
  return { ...target, isSuperAdmin };
}
