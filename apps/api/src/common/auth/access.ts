import { ForbiddenException } from '@nestjs/common';
import type { AuthUser } from './auth-user';

export type AccessScope = 'global' | 'organization' | 'branch' | 'self';

/**
 * Explicit role-to-scope mapping. Unknown roles are denied rather than
 * silently falling back to a broader scope.
 */
const SCOPE_BY_ROLE: Record<string, AccessScope> = {
  super_admin: 'global',
  company_admin: 'organization',
  hr_manager: 'organization',
  accountant: 'organization',
  branch_manager: 'branch',
  employee: 'self',
};

const SCOPE_RANK: Record<AccessScope, number> = {
  self: 1,
  branch: 2,
  organization: 3,
  global: 4,
};

const EMPLOYEE_DIRECTORY_ROLES = new Set([
  'super_admin',
  'company_admin',
  'hr_manager',
  'branch_manager',
]);

const EMPLOYEE_MANAGEMENT_ROLES = new Set([
  'super_admin',
  'company_admin',
  'hr_manager',
  'branch_manager',
]);

/**
 * Resolve the effective data scope for a user. Multi-role users receive the
 * highest explicit scope, but every assigned role must be known.
 */
export function resolveAccessScope(user: AuthUser): AccessScope {
  if (user.roles.length === 0) {
    throw new ForbiddenException('No role assigned');
  }

  let resolved: AccessScope | undefined;

  for (const role of user.roles) {
    const scope = SCOPE_BY_ROLE[role];

    if (!scope) {
      throw new ForbiddenException('Unknown role');
    }

    if (!resolved || SCOPE_RANK[scope] > SCOPE_RANK[resolved]) {
      resolved = scope;
    }
  }

  return resolved as AccessScope;
}

export function isEmployeeOnly(user: AuthUser): boolean {
  return resolveAccessScope(user) === 'self';
}

export function canViewEmployeeDirectory(user: AuthUser): boolean {
  resolveAccessScope(user);
  return user.roles.some((role) =>
    EMPLOYEE_DIRECTORY_ROLES.has(role),
  );
}

export function canManageEmployees(user: AuthUser): boolean {
  resolveAccessScope(user);
  return user.roles.some((role) =>
    EMPLOYEE_MANAGEMENT_ROLES.has(role),
  );
}

export function assertEmployeeReadAccess(
  user: AuthUser,
  employee: {
    id: string;
    organizationId: string;
    branchId: string;
  },
): void {
  const scope = resolveAccessScope(user);

  if (scope === 'global') {
    return;
  }

  if (user.organizationId !== employee.organizationId) {
    throw new ForbiddenException('Organization access denied');
  }

  if (scope === 'organization') {
    return;
  }

  if (scope === 'branch') {
    if (user.branchId !== employee.branchId) {
      throw new ForbiddenException('Branch access denied');
    }
    return;
  }

  if (user.employeeId && user.employeeId === employee.id) {
    return;
  }

  throw new ForbiddenException('Employee access denied');
}

export function canAccessAllBranches(user: AuthUser): boolean {
  const scope = resolveAccessScope(user);
  return scope === 'global' || scope === 'organization';
}

export function assertOrganizationAccess(
  user: AuthUser,
  organizationId: string,
): void {
  const scope = resolveAccessScope(user);

  if (scope === 'global') {
    return;
  }

  if (user.organizationId !== organizationId) {
    throw new ForbiddenException('Organization access denied');
  }
}

export function assertBranchAccess(
  user: AuthUser,
  organizationId: string,
  branchId: string,
): void {
  assertOrganizationAccess(user, organizationId);
  const scope = resolveAccessScope(user);

  if (scope === 'global' || scope === 'organization') {
    return;
  }

  if (scope === 'branch' && user.branchId === branchId) {
    return;
  }

  throw new ForbiddenException('Branch access denied');
}
