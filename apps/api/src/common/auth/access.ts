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

/**
 * Check effective scope because a manager may also have an employee link.
 * The presence of that link alone does not imply self-only access.
 */
export function isEmployeeOnly(user: AuthUser): boolean {
  return resolveAccessScope(user) === 'self';
}

/**
 * Directory browsing is a separate permission from reading one record.
 * Validate the complete role set before matching a directory grant.
 */
export function canViewEmployeeDirectory(user: AuthUser): boolean {
  resolveAccessScope(user);
  return user.roles.some((role) =>
    EMPLOYEE_DIRECTORY_ROLES.has(role),
  );
}

/**
 * Keep the write policy independent from the directory policy. Future
 * read-only directory grants must not imply access to personnel changes.
 */
export function canManageEmployees(user: AuthUser): boolean {
  resolveAccessScope(user);
  return user.roles.some((role) =>
    EMPLOYEE_MANAGEMENT_ROLES.has(role),
  );
}

/**
 * Order checks from tenant to branch to self. For self access compare
 * the linked employee UUID, since the login account and personnel record
 * are distinct entities even when they share an email address.
 */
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

/**
 * Indicates whether branch filtering may be omitted. Organization-level
 * callers still need the tenant predicate on every query.
 */
export function canAccessAllBranches(user: AuthUser): boolean {
  const scope = resolveAccessScope(user);
  return scope === 'global' || scope === 'organization';
}

/**
 * Only a global scope can cross the organization boundary. A successful
 * check here does not yet establish branch or employee ownership.
 */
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

/**
 * Check the tenant before comparing branch IDs. Self-service callers
 * must use the employee-specific policy even if a branch is linked.
 */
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
