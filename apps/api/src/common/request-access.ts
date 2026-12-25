import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { assertOrganizationAccess, resolveAccessScope } from './auth/access';
import type { AuthUser } from './auth/auth-user';
import { ADMIN_ROLES } from './auth/role-groups';

/**
 * Requests are listed within the current organization even for global users.
 * Each feature applies its own date range after resolving the actor's scope.
 */
export function requestScope<T extends string>(
  user: AuthUser,
  query: { status?: T; employeeId?: string },
) {
  const scope = resolveAccessScope(user);
  const where: {
    organizationId: string;
    employeeId?: string;
    branchId?: string;
    status?: T;
  } = {
    organizationId: user.organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
  };
  if (scope === 'self') {
    if (!user.employeeId)
      throw new ForbiddenException('Employee account is not linked');
    if (query.employeeId && query.employeeId !== user.employeeId) {
      throw new ForbiddenException('Employee access denied');
    }
    where.employeeId = user.employeeId;
  } else if (scope === 'branch') {
    if (!user.branchId) throw new ForbiddenException('Branch scope required');
    where.branchId = user.branchId;
  }
  return where;
}

/** Requests submitted on one's own behalf need a current, active employee link. */
export async function requireRequestEmployee(
  prisma: PrismaService,
  user: AuthUser,
) {
  if (!user.employeeId) {
    throw new ForbiddenException('Employee account is not linked');
  }

  const employee = await prisma.employee.findUnique({
    where: { id: user.employeeId },
    select: {
      id: true,
      fullName: true,
      organizationId: true,
      branchId: true,
      status: true,
    },
  });

  if (!employee || employee.organizationId !== user.organizationId) {
    throw new ForbiddenException('Employee access denied');
  }

  if (employee.status !== 'active') {
    throw new ForbiddenException('Employee account is not active');
  }

  return employee;
}

/**
 * Whether the record is the caller's own and somebody else has to write it.
 * A company administrator still can: a small company may have nobody above them.
 */
export function isOwnRecord(employeeId: string, user: AuthUser): boolean {
  const administers = user.roles.some((role) =>
    (ADMIN_ROLES as readonly string[]).includes(role),
  );
  return user.employeeId === employeeId && !administers;
}

/** Branch managers and HR never decide on their own request. */
export function assertRequestManager(
  request: { organizationId: string; branchId: string; employeeId: string },
  user: AuthUser,
): void {
  assertOrganizationAccess(user, request.organizationId);
  const scope = resolveAccessScope(user);
  if (isOwnRecord(request.employeeId, user)) {
    throw new ForbiddenException('Someone else must decide on your request');
  }
  if (scope === 'global' || scope === 'organization') return;

  if (scope === 'branch' && request.branchId === user.branchId) {
    return;
  }

  throw new ForbiddenException('Manager access denied');
}
