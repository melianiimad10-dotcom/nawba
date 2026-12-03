import type { Messages } from './ar';
import { attendance } from './en/attendance';
import { branches } from './en/branches';
import { commandPalette } from './en/commandPalette';
import { common } from './en/common';
import { dashboard } from './en/dashboard';
import { employees } from './en/employees';
import { errors } from './en/errors';
import { language } from './en/language';
import { login } from './en/login';
import { me } from './en/me';
import { nav } from './en/nav';
import { offline } from './en/offline';
import { qr } from './en/qr';
import { reports } from './en/reports';
import { requests } from './en/requests';
import { roles } from './en/roles';
import { shifts } from './en/shifts';
import { status } from './en/status';
import { table } from './en/table';
import { users } from './en/users';

/** Public dictionary shape stays unchanged across all three locales. */
export const en: Messages = {
  common,
  nav,
  commandPalette,
  roles,
  login,
  dashboard,
  attendance,
  employees,
  users,
  branches,
  status,
  table,
  errors,
  me,
  requests,
  reports,
  shifts,
  offline,
  qr,
  language,
};
