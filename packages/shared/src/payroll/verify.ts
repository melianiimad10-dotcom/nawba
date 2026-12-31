import type { PayslipSnapshot } from '../schemas/payroll';
import { calculatePay } from './engine';
import { paidCalendarDays } from './period';
import { findPayrollRules, PayrollError } from './rules';
import { completeSnapshot, type CompleteSnapshot } from './snapshot';
import type { Verification, VerifiedLine } from './types';

const COMPUTED = [
  'proratedBase',
  'overtime',
  'gross',
  'cnas',
  'taxable',
  'irg',
  'net',
  'employerContribution',
  'socialWorks',
] as const;

const compare = (
  key: VerifiedLine['key'],
  stored: number,
  computed: number,
): VerifiedLine => ({ key, stored, computed, ok: stored === computed });

/** Recent payslips carry the hiring date, so the paid days can be checked too. */
function verifyDays(s: CompleteSnapshot): VerifiedLine[] {
  if (!s.month || !s.startDate) return [];
  const days = paidCalendarDays(s.month, s.startDate);
  return [
    compare('paidDays', s.paidDays, days.paidDays),
    compare('daysInMonth', s.daysInMonth, days.daysInMonth),
  ];
}

/**
 * Recalculates a payslip from its inputs, with no server involved, and compares
 * every calculated line. It cannot tell whether the inputs themselves (base,
 * bonus, absence, approved minutes) are the right ones.
 */
export function verifySnapshot(snapshot: PayslipSnapshot): Verification {
  const rules = findPayrollRules(snapshot.rules);
  if (!rules)
    return { status: 'unverifiable', lines: [], reason: 'unknown_rules' };
  const s = completeSnapshot(snapshot);
  try {
    const result = calculatePay(s, { ...s, rules });
    const lines = [
      ...verifyDays(s),
      ...COMPUTED.map((key) => compare(key, s[key], result[key])),
    ];
    const ok = lines.every((entry) => entry.ok);
    return { status: ok ? 'match' : 'mismatch', lines };
  } catch (error) {
    if (!(error instanceof PayrollError)) throw error;
    return { status: 'unverifiable', lines: [], reason: 'invalid_amounts' };
  }
}
