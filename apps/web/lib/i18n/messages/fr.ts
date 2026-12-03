import type { Messages } from './ar';
import { attendance } from './fr/attendance';
import { branches } from './fr/branches';
import { commandPalette } from './fr/commandPalette';
import { common } from './fr/common';
import { dashboard } from './fr/dashboard';
import { employees } from './fr/employees';
import { errors } from './fr/errors';
import { language } from './fr/language';
import { login } from './fr/login';
import { me } from './fr/me';
import { nav } from './fr/nav';
import { offline } from './fr/offline';
import { qr } from './fr/qr';
import { reports } from './fr/reports';
import { requests } from './fr/requests';
import { roles } from './fr/roles';
import { shifts } from './fr/shifts';
import { status } from './fr/status';
import { table } from './fr/table';
import { users } from './fr/users';

/** Public dictionary shape stays unchanged across all three locales. */
export const fr: Messages = {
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
