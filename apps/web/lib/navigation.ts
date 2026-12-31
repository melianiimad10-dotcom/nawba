import { canManageHR } from '@nawba/shared';
import type { AuthenticatedUser } from '@nawba/shared';
import type { Locale } from './i18n/locales';
import type { Messages } from './i18n/messages';
import { HIDDEN_PAGES, navLabel } from './vocabulary';
import {
  canApproveRequests,
  canManageBranches,
  canManageAttendance,
  canManageQr,
  canManageShifts,
  canManageUsers,
  canViewEmployeeDirectory,
  canViewReports,
  canViewSystem,
  canWatchCameras,
  isEmployeeOnly,
} from './roles';

export type NavGroupId = 'overview' | 'operations' | 'organization' | 'trust';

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
  | 'users'
  | 'ledger'
  | 'cameras'
  | 'cameraRegister'
  | 'control'
  | 'security'
  | 'fairness'
  | 'swaps'
  | 'fileViews'
  | 'holidays'
  | 'staffing'
  | 'myData'
  | 'guide'
  | 'rollCall'
  | 'wall'
  | 'start'
  | 'witness'
  | 'alerts'
  | 'notifications'
  | 'audit'
  | 'system';

/** What each role opens every day, in the order of the menu: seven pages at most. */
const EVERYDAY = {
  admin: ['/dashboard', '/roll-call', '/requests', '/employees', '/payroll'],
  hr: ['/dashboard', '/roll-call', '/requests', '/employees', '/hr'],
  manager: ['/dashboard', '/roll-call', '/requests', '/shifts', '/employees'],
  accountant: ['/dashboard', '/payroll', '/reports'],
  employee: ['/scan', '/payroll', '/ledger'],
} as const;

/** With several roles, the widest one decides. */
function everydayPages(user: AuthenticatedUser): readonly string[] {
  if (canManageBranches(user)) return EVERYDAY.admin;
  if (user.roles.includes('hr_manager')) return EVERYDAY.hr;
  if (user.roles.includes('branch_manager')) return EVERYDAY.manager;
  if (user.roles.includes('accountant')) return EVERYDAY.accountant;
  return EVERYDAY.employee;
}

/**
 * The short menu. Everything else stays one click away. `settingUp` puts the
 * first steps on top until they are all done.
 */
export function everydayItems(
  user: AuthenticatedUser,
  items: NavItem[],
  settingUp = false,
): NavItem[] {
  return [...(settingUp ? ['/start'] : []), '/me', ...everydayPages(user), '/guide'].flatMap(
    (href) => items.find((item) => item.href === href) ?? [],
  );
}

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
  'trust',
];

export function navGroupLabel(group: NavGroupId, nav: Messages['nav']): string {
  const labels: Record<NavGroupId, string> = {
    overview: nav.groupOverview,
    operations: nav.groupOperations,
    organization: nav.groupOrganization,
    trust: nav.groupTrust,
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

  if (canManageAttendance(user)) {
    items.push({
      href: '/roll-call',
      label: nav.rollCall,
      hint: nav.rollCallHint,
      icon: 'rollCall',
      group: 'overview',
    });
    items.push({
      href: '/wall',
      label: nav.wall,
      hint: nav.wallHint,
      icon: 'wall',
      group: 'overview',
    });
    items.push({
      href: '/control',
      label: nav.control,
      hint: nav.controlHint,
      icon: 'control',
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

  items.push({
    href: '/notifications',
    label: nav.notifications,
    hint: nav.notificationsHint,
    icon: 'notifications',
    group: 'overview',
  });

  return items;
}

/** The live wall for those who may watch, the viewing register for everyone else. */
function cameraItem(user: AuthenticatedUser, nav: Messages['nav']): NavItem {
  return canWatchCameras(user)
    ? {
        href: '/cameras',
        label: nav.cameras,
        hint: nav.camerasHint,
        icon: 'cameras',
        group: 'operations',
      }
    : {
        href: '/cameras/register',
        label: nav.cameraRegister,
        hint: nav.cameraRegisterHint,
        icon: 'cameraRegister',
        group: 'trust',
      };
}

/** Payroll, reports, attendance, shift, QR, camera, proof, and scan entries. */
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

  if (canManageShifts(user) || user.employeeId) {
    items.push({
      href: '/fairness',
      label: nav.fairness,
      hint: nav.fairnessHint,
      icon: 'fairness',
      group: 'operations',
    });
    items.push({
      href: '/swaps',
      label: nav.swaps,
      hint: nav.swapsHint,
      icon: 'swaps',
      group: 'operations',
    });
  }

  if (canManageShifts(user)) {
    items.push({
      href: '/staffing',
      label: nav.staffing,
      hint: nav.staffingHint,
      icon: 'staffing',
      group: 'operations',
    });
  }

  if (canManageAttendance(user) || user.employeeId) {
    items.push({
      href: '/alerts',
      label: nav.alerts,
      hint: nav.alertsHint,
      icon: 'alerts',
      group: 'trust',
    });
  }

  items.push({
    href: '/witness',
    label: nav.witness,
    hint: nav.witnessHint,
    icon: 'witness',
    group: 'trust',
  });

  if (canManageQr(user)) {
    items.push({
      href: '/qr',
      label: nav.qr,
      hint: nav.qrHint,
      icon: 'qr',
      group: 'operations',
    });
  }

  items.push(cameraItem(user, nav), {
    href: '/ledger',
    label: nav.ledger,
    hint: nav.ledgerHint,
    icon: 'ledger',
    group: 'trust',
  });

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
      href: '/start',
      label: nav.start,
      hint: nav.startHint,
      icon: 'start',
      group: 'organization',
    });
    items.push({
      href: '/users',
      label: nav.users,
      hint: nav.usersHint,
      icon: 'users',
      group: 'organization',
    });
  }

  if (canManageUsers(user)) {
    items.push({
      href: '/audit',
      label: nav.audit,
      hint: nav.auditHint,
      icon: 'audit',
      group: 'trust',
    });
  }

  if (canViewSystem(user)) {
    items.push({
      href: '/system',
      label: nav.system,
      hint: nav.systemHint,
      icon: 'system',
      group: 'organization',
    });
  }

  items.push({
    href: '/holidays',
    label: nav.holidays,
    hint: nav.holidaysHint,
    icon: 'holidays',
    group: 'organization',
  });

  if (user.employeeId) {
    items.push({
      href: '/my-data',
      label: nav.myData,
      hint: nav.myDataHint,
      icon: 'myData',
      group: 'trust',
    });
    items.push({
      href: '/file-views',
      label: nav.fileViews,
      hint: nav.fileViewsHint,
      icon: 'fileViews',
      group: 'trust',
    });
  }

  items.push({
    href: '/security',
    label: nav.security,
    hint: nav.securityHint,
    icon: 'security',
    group: 'trust',
  });
  items.push({
    href: '/guide',
    label: nav.guide,
    hint: nav.guideHint,
    icon: 'guide',
    group: 'organization',
  });

  return items;
}

export function buildNavItems(
  user: AuthenticatedUser,
  nav: Messages['nav'],
  locale: Locale,
): NavItem[] {
  const kind = user.organizationKind ?? 'company';
  return [
    ...overviewItems(user, nav),
    ...operationsItems(user, nav),
    ...organizationItems(user, nav),
  ]
    .filter(({ href }) => !HIDDEN_PAGES[kind].has(href))
    .map((item) => ({ ...item, label: navLabel(item.href, kind, locale) ?? item.label }));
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
