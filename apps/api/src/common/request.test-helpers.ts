import type { AuthUser } from './auth/auth-user';

/** Return fresh actors so a feature test cannot mutate another suite's roles. */
export function requestActors(organizationId: string, branchId: string) {
  const employeeId = 'emp-1';
  const employeeUser: AuthUser = {
    userId: 'user-employee',
    organizationId,
    branchId,
    employeeId,
    roles: ['employee'],
  };

  const branchManager: AuthUser = {
    userId: 'user-manager',
    organizationId,
    branchId,
    roles: ['branch_manager'],
  };
  const employeeRecord = {
    id: employeeId,
    fullName: 'Employee One',
    organizationId,
    branchId,
    status: 'active',
  };
  return { employeeUser, branchManager, employeeRecord };
}

export function hrActor(organizationId: string): AuthUser {
  return { userId: 'user-hr', organizationId, roles: ['hr_manager'] };
}

/** Compare only the scope predicate. Features can add their own filters and paging. */
export function scopedQuery(filter: { employeeId?: string; branchId?: string }) {
  return expect.objectContaining({ where: expect.objectContaining(filter) });
}
