import {
  MANAGER_ROLES,
  type AuthUser,
} from '../common/auth';
import { resolveAccessScope } from '../common/auth/access';
import type { SwapProblem, SwapSide } from '@nawba/shared';

/**
 * Branch whose swaps the caller may decide: one, all of the organization
 * (undefined), or none (null). Only manager roles count, so that being an
 * accountant as well does not widen a branch manager's reach.
 */
export function managedBranch(user: AuthUser): string | undefined | null {
  const roles = user.roles.filter((role) =>
    (MANAGER_ROLES as readonly string[]).includes(role),
  );
  if (roles.length === 0) return null;
  return resolveAccessScope({ ...user, roles }) === 'branch'
    ? (user.branchId ?? null)
    : undefined;
}

export function managesBranch(user: AuthUser, branchId: string): boolean {
  const managed = managedBranch(user);
  return managed === undefined || managed === branchId;
}

/** The side the caller takes in a swap, or null. */
export function sideOf(
  user: AuthUser,
  swap: { requesterId: string; colleagueId: string },
): SwapSide | null {
  if (!user.employeeId) return null;
  if (user.employeeId === swap.requesterId) return 'requester';
  return user.employeeId === swap.colleagueId ? 'colleague' : null;
}

/** Leave and working time of the other person are private: only say it is impossible. */
export function visibleProblems(
  problems: SwapProblem[],
  side: SwapSide | null,
  manages: boolean,
): SwapProblem[] {
  if (manages) return problems;
  const hidden = ({ kind, side: who }: SwapProblem) =>
    who !== side && (kind === 'leave' || kind === 'rest' || kind === 'days');
  const shown = problems.filter((problem) => !hidden(problem));
  const other = problems.find(hidden);
  return other ? [...shown, { kind: 'other', side: other.side, date: null }] : shown;
}
