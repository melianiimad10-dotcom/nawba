import type { NavItem } from './navigation';

import type { AuthenticatedUser } from '@nawba/shared';
import type { Messages } from './i18n/messages';
import {
  canManageAttendance,
  canManageQr,
  canManageShifts,
  canManageUsers,
  canViewEmployeeDirectory,
  canViewReports,
  canViewSystem,
  canWatchCameras,
} from './roles';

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
export function operationsItems(user: AuthenticatedUser, nav: Messages['nav']): NavItem[] {
  const items: NavItem[] = [];

  if (
    user.employeeId ||
    user.roles.some((role) => ['accountant', 'company_admin', 'super_admin'].includes(role))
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

  return [...items, ...attendanceItems(user, nav)];
}

function attendanceItems(user: AuthenticatedUser, nav: Messages['nav']): NavItem[] {
  const items: NavItem[] = [];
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
export function organizationItems(user: AuthenticatedUser, nav: Messages['nav']): NavItem[] {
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

  return [...items, ...systemItems(user, nav)];
}

function systemItems(user: AuthenticatedUser, nav: Messages['nav']): NavItem[] {
  const items: NavItem[] = [];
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
