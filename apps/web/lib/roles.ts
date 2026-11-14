import type { AuthenticatedUser } from '@workforce/shared';

const EMPLOYEE_DIRECTORY_ROLES = [
  'super_admin',
  'company_admin',
  'hr_manager',
  'branch_manager',
];

const ATTENDANCE_MANAGEMENT_ROLES = [
  'super_admin',
  'company_admin',
  'hr_manager',
  'branch_manager',
];

const USER_MANAGEMENT_ROLES = ['super_admin', 'company_admin'];

const REQUEST_APPROVAL_ROLES = [
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
];

const REPORT_VIEW_ROLES = [
  'accountant',
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
];

const QR_MANAGEMENT_ROLES = [
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
];

export function hasAnyRole(
  user: AuthenticatedUser,
  roles: string[],
): boolean {
  return user.roles.some((role) => roles.includes(role));
}

export function isEmployeeOnly(
  user: AuthenticatedUser,
): boolean {
  return (
    user.roles.length > 0 &&
    user.roles.every((role) => role === 'employee')
  );
}

export function canViewEmployeeDirectory(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, EMPLOYEE_DIRECTORY_ROLES);
}

export function canManageAttendance(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, ATTENDANCE_MANAGEMENT_ROLES);
}

export function canManageUsers(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, USER_MANAGEMENT_ROLES);
}

export function canApproveRequests(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, REQUEST_APPROVAL_ROLES);
}

export function canViewReports(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, REPORT_VIEW_ROLES);
}

export function canManageQr(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, QR_MANAGEMENT_ROLES);
}

const SHIFT_MANAGEMENT_ROLES = [
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
];

export function canManageShifts(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, SHIFT_MANAGEMENT_ROLES);
}

const BRANCH_ADMIN_ROLES = ['super_admin', 'company_admin'];

const DEPARTMENT_ADMIN_ROLES = [
  'super_admin',
  'company_admin',
  'branch_manager',
];

export function canManageBranches(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, BRANCH_ADMIN_ROLES);
}

export function canManageDepartments(
  user: AuthenticatedUser,
): boolean {
  return hasAnyRole(user, DEPARTMENT_ADMIN_ROLES);
}
