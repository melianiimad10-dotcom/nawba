import type { RoleName } from '@nawba/shared';

/**
 * Named role groups reused by controller route policies.
 *
 * Keeping these lists in one place means a new role (or a change in who may
 * approve requests) is decided once instead of being copy-pasted across every
 * `@Roles(...)` decorator.
 */

/** Organization-wide administrators. */
export const ADMIN_ROLES = [
  'super_admin',
  'company_admin',
] as const satisfies readonly RoleName[];

/** Roles that manage people and approve requests (leave, overtime, corrections). */
export const MANAGER_ROLES = [
  ...ADMIN_ROLES,
  'branch_manager',
  'hr_manager',
] as const satisfies readonly RoleName[];

/** Back-office roles with read access: managers plus the accountant. */
export const STAFF_ROLES = [
  ...MANAGER_ROLES,
  'accountant',
] as const satisfies readonly RoleName[];

/** Roles that may submit their own requests: managers plus employees. */
export const REQUESTER_ROLES = [
  ...MANAGER_ROLES,
  'employee',
] as const satisfies readonly RoleName[];

/** Every authenticated role. */
export const ALL_ROLES = [
  ...STAFF_ROLES,
  'employee',
] as const satisfies readonly RoleName[];
