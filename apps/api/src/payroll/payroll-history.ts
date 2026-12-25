import {
  completeSnapshot,
  type PayrollChange,
  type PayslipSnapshot,
} from '@nawba/shared';

const COMPARED = [
  'name',
  'number',
  'employer',
  'employmentType',
  'base',
  'workRate',
  'proratedBase',
  'bonus',
  'absence',
  'advance',
  'premium',
  'relief',
  'minutes',
  'overtime',
  'gross',
  'cnas',
  'taxable',
  'irg',
  'net',
  'employerContribution',
  'socialWorks',
  'rulesConfirmed',
] as const;

export interface PayrollVersion {
  status: string;
  snapshot: PayslipSnapshot;
}

/** Paid days as text; a full month reads the same in old and new payslips. */
function dayShare(snapshot: PayslipSnapshot) {
  const { paidDays, daysInMonth } = completeSnapshot(snapshot);
  return paidDays === daysInMonth ? null : `${paidDays}/${daysInMonth}`;
}

/** Lists what differs between two versions; the first version has no changes. */
export function payrollChanges(
  previous: PayrollVersion | undefined,
  current: PayrollVersion,
): PayrollChange[] {
  if (!previous) return [];
  const before = completeSnapshot(previous.snapshot);
  const after = completeSnapshot(current.snapshot);
  return [
    { key: 'status', before: previous.status, after: current.status },
    { key: 'days', before: dayShare(before), after: dayShare(after) },
    ...COMPARED.map((key) => ({ key, before: before[key], after: after[key] })),
  ].filter((change) => change.before !== change.after);
}
