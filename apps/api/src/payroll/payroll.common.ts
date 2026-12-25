import { ConflictException } from '@nestjs/common';
import {
  paidCalendarDays,
  PAYABLE_EMPLOYMENT_TYPES,
  type PayslipSnapshot,
} from '@nawba/shared';
import type { Prisma } from '@prisma/client';

export const PAYROLL_MANAGERS = [
  'accountant',
  'company_admin',
  'super_admin',
] as const;

/** Conflict returned when the caller worked on an outdated revision. */
export function payrollChanged() {
  return new ConflictException(
    'Payroll changed. Reload and review the current draft.',
  );
}

/** Half-open UTC date range covering a YYYY-MM month. */
export function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { gte: start, lt: end };
}

/** Calendar day of a PostgreSQL DATE, which Prisma returns as UTC midnight. */
export function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Employees payable in a month, including those hired during it. */
export function payableIn(organizationId: string, month: string) {
  return {
    organizationId,
    employmentType: { in: [...PAYABLE_EMPLOYMENT_TYPES] },
    startDate: { lt: monthRange(month).lt },
  } satisfies Prisma.EmployeeWhereInput;
}

/** Days to pay, always counted from the stored hiring date. */
export function employeeDays(month: string, startDate: Date) {
  return paidCalendarDays(month, isoDay(startDate));
}

/** Types the JSON column, which only this module writes. */
export function readSnapshot(value: Prisma.JsonValue) {
  return value as unknown as PayslipSnapshot;
}
