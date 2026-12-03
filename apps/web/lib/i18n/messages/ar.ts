import { attendance } from './ar/attendance';
import { branches } from './ar/branches';
import { commandPalette } from './ar/commandPalette';
import { common } from './ar/common';
import { dashboard } from './ar/dashboard';
import { employees } from './ar/employees';
import { errors } from './ar/errors';
import { language } from './ar/language';
import { login } from './ar/login';
import { me } from './ar/me';
import { nav } from './ar/nav';
import { offline } from './ar/offline';
import { qr } from './ar/qr';
import { reports } from './ar/reports';
import { requests } from './ar/requests';
import { roles } from './ar/roles';
import { shifts } from './ar/shifts';
import { status } from './ar/status';
import { table } from './ar/table';
import { users } from './ar/users';

/** Public dictionary shape stays unchanged across all three locales. */
export const ar = {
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

export type Messages = typeof ar;
