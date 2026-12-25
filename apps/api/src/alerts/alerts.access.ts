import { ForbiddenException } from '@nestjs/common';
import type { AlertDto, FoundAlert } from '@nawba/shared';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';

/**
 * The branch a manager is limited to, or undefined for the whole organization.
 * A branch manager may not ask for another branch.
 */
export function managedBranch(user: AuthUser, asked?: string): string | undefined {
  const scope = resolveAccessScope(user);
  if (scope !== 'branch') return undefined;
  if (!user.branchId || (asked && asked !== user.branchId)) {
    throw new ForbiddenException('Branch access denied');
  }
  return user.branchId;
}

/**
 * An alert that reaches another branch is left to the organization's managers:
 * showing it here would name people this manager does not supervise.
 */
export function visibleInBranch(alert: FoundAlert, branchId?: string): boolean {
  return !branchId || alert.branchIds.every((id) => id === branchId);
}

/** Nobody concludes about themselves or about punches they typed. */
export function reviewBlock(alert: FoundAlert, user: AuthUser): AlertDto['blocked'] {
  if (user.employeeId && alert.people.includes(user.employeeId)) return 'about_you';
  return alert.punches.some(({ typedBy }) => typedBy === user.userId)
    ? 'typed_by_you'
    : null;
}
