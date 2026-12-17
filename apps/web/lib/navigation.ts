import { canManageHR } from '@nawba/shared';
import type { AuthenticatedUser } from '@nawba/shared';
import type { Messages } from './i18n/messages';
import {
  canApproveRequests,
  canManageAttendance,
  canManageQr,
  canManageShifts,
  canManageUsers,
  canViewEmployeeDirectory,
  canViewReports,
  isEmployeeOnly,
} from './roles';

export type NavGroupId = 'overview' | 'operations' | 'organization';

export type NavIconKey =
  | 'dashboard'
  | 'me'
  | 'requests'
  | 'reports'
  | 'attendance'
  | 'shifts'
  | 'qr'
  | 'scan'
  | 'employees'
  | 'branches'
  | 'users';

export interface NavItem {
  href: string;
  label: string;
  hint: string;
  icon: NavIconKey;
  group: NavGroupId;
}

export const navGroupOrder: NavGroupId[] = [
  'overview',
  'operations',
  'organization',
];

export function navGroupLabel(group: NavGroupId, nav: Messages['nav']): string {
  const labels: Record<NavGroupId, string> = {
    overview: nav.groupOverview,
    operations: nav.groupOperations,
    organization: nav.groupOrganization,
  };

  return labels[group];
}

/** Dashboard, self-service, and approval entries. */
function overviewItems(
  user: AuthenticatedUser,
  nav: Messages['nav'],
): NavItem[] {
  const employeeOnly = isEmployeeOnly(user);
  const items: NavItem[] = [];

  if (!employeeOnly) {
    items.push({
      href: '/dashboard',
      label: nav.dashboard,
      hint: nav.dashboardHint,
      icon: 'dashboard',
      group: 'overview',
    });
  }

  if (user.employeeId || employeeOnly) {
    items.push({
      href: '/me',
      label: nav.me,
      hint: nav.meHint,
      icon: 'me',
      group: 'overview',
    });
  }

  if (canManageHR(user))
    items.push({
      href: '/hr',
      label: nav.hr,
      hint: nav.hr,
      icon: 'users',
      group: 'overview',
    });

  if (canApproveRequests(user)) {
    items.push({
      href: '/requests',
      label: nav.requests,
      hint: nav.requestsHint,
      icon: 'requests',
      group: 'overview',
    });
  }

  return items;
}

/** Payroll, reports, attendance, shift, QR, and scan entries. */
function operationsItems(
  user: AuthenticatedUser,
  nav: Messages['nav'],
): NavItem[] {
  const items: NavItem[] = [];

  if (
    user.employeeId ||
    user.roles.some((role) =>
      ['accountant', 'company_admin', 'super_admin'].includes(role),
    )
  ) {
    items.push({
      href: '/payroll',
      label: nav.payroll,
      hint: nav.payroll,
      icon: 'reports',
      group: 'operations',
    });
  }

  if (canViewReports(user)) {
    items.push({
      href: '/reports',
      label: nav.reports,
      hint: nav.reportsHint,
      icon: 'reports',
      group: 'overview',
    });
  }

  if (canManageAttendance(user)) {
    items.push({
      href: '/attendance',
      label: nav.attendance,
      hint: nav.attendanceHint,
      icon: 'attendance',
      group: 'operations',
    });
  }

  if (canManageShifts(user)) {
    items.push({
      href: '/shifts',
      label: nav.shifts,
      hint: nav.shiftsHint,
      icon: 'shifts',
      group: 'operations',
    });
  }

  if (canManageQr(user)) {
    items.push({
      href: '/qr',
      label: nav.qr,
      hint: nav.qrHint,
      icon: 'qr',
      group: 'operations',
    });
  }

  if (user.employeeId) {
    items.push({
      href: '/scan',
      label: nav.scan,
      hint: nav.scanHint,
      icon: 'scan',
      group: 'operations',
    });
  }

  return items;
}

/** Directory, branch, and account-management entries. */
function organizationItems(
  user: AuthenticatedUser,
  nav: Messages['nav'],
): NavItem[] {
  const items: NavItem[] = [];

  if (canViewEmployeeDirectory(user)) {
    items.push(
      {
        href: '/employees',
        label: nav.employees,
        hint: nav.employeesHint,
        icon: 'employees',
        group: 'organization',
      },
      {
        href: '/branches',
        label: nav.branches,
        hint: nav.branchesHint,
        icon: 'branches',
        group: 'organization',
      },
    );
  }

  if (canManageUsers(user)) {
    items.push({
      href: '/users',
      label: nav.users,
      hint: nav.usersHint,
      icon: 'users',
      group: 'organization',
    });
  }

  return items;
}

export function buildNavItems(
  user: AuthenticatedUser,
  nav: Messages['nav'],
): NavItem[] {
  return [
    ...overviewItems(user, nav),
    ...operationsItems(user, nav),
    ...organizationItems(user, nav),
  ];
}

export function findCurrentNavItem(
  pathname: string,
  items: NavItem[],
): NavItem | undefined {
  return [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    );
}
