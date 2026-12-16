import { requireBranchInOrganization } from '../common/auth/organization-records';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ListUsersQuery, UserListItem } from '@nawba/shared';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';

/** Standard user projection including branch, employee link, and role names. */
export const USER_SELECT = {
  id: true,
  organizationId: true,
  email: true,
  fullName: true,
  status: true,
  branchId: true,
  employeeId: true,
  lastLoginAt: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
  employee: {
    select: { id: true, fullName: true, employeeNumber: true },
  },
  userRoles: { select: { role: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

/** Projected user record returned by Prisma queries using `USER_SELECT`. */
export type UserRecord = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>;

/** Resolves the target organization id permitted for the caller's access scope. */
export function resolveTargetOrganization(
  user: AuthUser,
  requestedOrganizationId?: string,
): string {
  if (resolveAccessScope(user) === 'global') {
    return requestedOrganizationId ?? user.organizationId;
  }
  if (
    requestedOrganizationId &&
    requestedOrganizationId !== user.organizationId
  ) {
    throw new ForbiddenException('Organization access denied');
  }
  return user.organizationId;
}

/** Builds the Prisma where-clause for listing organization users. */
export function buildUserWhere(
  organizationId: string,
  query: ListUsersQuery,
): Prisma.UserWhereInput {
  return {
    organizationId,
    ...(query.branchId ? { branchId: query.branchId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: 'insensitive' } },
            { fullName: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

/** Validates requested role names within the organization and enforces super-admin privilege. */
export async function resolveUserRoles(
  db: Prisma.TransactionClient | PrismaService,
  roleNames: string[],
  organizationId: string,
  user: AuthUser,
): Promise<Array<{ id: string; name: string }>> {
  const uniqueNames = [...new Set(roleNames)];
  if (
    uniqueNames.includes('super_admin') &&
    resolveAccessScope(user) !== 'global'
  ) {
    throw new ForbiddenException(
      'Only a super administrator can assign super_admin',
    );
  }

  const roles = await db.role.findMany({
    where: { organizationId, name: { in: uniqueNames } },
    select: { id: true, name: true },
  });
  if (roles.length !== uniqueNames.length) {
    throw new BadRequestException('Invalid role assignment');
  }
  return roles;
}

/** Verifies that a branch belongs to the target organization. */
export async function validateUserBranch(
  db: Prisma.TransactionClient | PrismaService,
  branchId: string,
  organizationId: string,
): Promise<void> {
  await requireBranchInOrganization(db, branchId, organizationId);
}

/** Verifies that an employee belongs to the target organization and returns its branch. */
export async function validateUserEmployee(
  db: Prisma.TransactionClient | PrismaService,
  employeeId: string,
  organizationId: string,
): Promise<{ id: string; branchId: string }> {
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, organizationId: true, branchId: true },
  });
  if (!employee || employee.organizationId !== organizationId) {
    throw new NotFoundException('Employee not found');
  }
  return employee;
}

/** Ensures an employee is not already linked to another user account. */
export async function ensureEmployeeUnlinked(
  db: Prisma.TransactionClient | PrismaService,
  employeeId: string,
  exceptUserId?: string,
): Promise<void> {
  const linked = await db.user.findUnique({
    where: { employeeId },
    select: { id: true },
  });
  if (linked && linked.id !== exceptUserId) {
    throw new ConflictException('Employee is already linked to an account');
  }
}

/** Maps a projected Prisma user record to the API `UserListItem` DTO. */
export function toUserListItem(user: UserRecord): UserListItem {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
    branchId: user.branchId,
    employeeId: user.employeeId,
    branch: user.branch,
    employee: user.employee,
    roles: user.userRoles.map((userRole) => userRole.role.name),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}
