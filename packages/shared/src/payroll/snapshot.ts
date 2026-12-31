import type { PayslipSnapshot } from '../schemas/payroll';

/** Fields added after the first payslips were issued. */
type AddedField =
  | 'workRate'
  | 'employmentType'
  | 'paidDays'
  | 'daysInMonth'
  | 'proratedBase'
  | 'rulesConfirmed';

export type CompleteSnapshot = PayslipSnapshot &
  Required<Pick<PayslipSnapshot, AddedField>>;

/**
 * Reads an older payslip as what it was: a full-time employee paid for a full
 * month under reviewed rules. The stored record itself is never rewritten.
 */
export function completeSnapshot(snapshot: PayslipSnapshot): CompleteSnapshot {
  return {
    ...snapshot,
    workRate: snapshot.workRate ?? 100,
    employmentType: snapshot.employmentType ?? 'full_time',
    paidDays: snapshot.paidDays ?? 1,
    daysInMonth: snapshot.daysInMonth ?? 1,
    proratedBase: snapshot.proratedBase ?? snapshot.base,
    rulesConfirmed: snapshot.rulesConfirmed ?? true,
  };
}

/** Whether the base was reduced for part-time work or a partial month. */
export function isProrated(snapshot: PayslipSnapshot) {
  const { workRate, paidDays, daysInMonth } = completeSnapshot(snapshot);
  return workRate !== 100 || paidDays !== daysInMonth;
}
