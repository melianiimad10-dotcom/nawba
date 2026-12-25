import dz2026 from './rules/dz-2026.json';
import type { PayrollRules } from './types';

/** Oldest first. Add a file per change of law instead of editing an old one. */
const RULES = [dz2026 as PayrollRules];

/** Reason codes the API translates into HTTP errors. */
export type PayrollErrorCode =
  | 'no_rules'
  | 'base_below_minimum'
  | 'invalid_work_rate'
  | 'premium_below_minimum'
  | 'invalid_days'
  | 'absence_exceeds_base'
  | 'advance_exceeds_pay';

const MESSAGES: Record<PayrollErrorCode, string> = {
  no_rules: 'No payroll rules cover this month',
  base_below_minimum: 'Base salary is below the minimum wage',
  invalid_work_rate: 'Work rate is outside the legal part-time range',
  premium_below_minimum: 'Overtime premium is below the legal minimum',
  invalid_days: 'Paid days do not fit the month',
  absence_exceeds_base: 'Absence exceeds base salary',
  advance_exceeds_pay: 'Advance exceeds available pay',
};

/** A refused calculation, independent of any web framework. */
export class PayrollError extends Error {
  constructor(readonly code: PayrollErrorCode) {
    super(MESSAGES[code]);
    this.name = 'PayrollError';
  }
}

/**
 * Finds the rules for a YYYY-MM month. Later months keep the latest rules, but
 * `confirmed` is false once the month is past the last reviewed one.
 */
export function resolvePayrollRules(month: string): {
  rules: PayrollRules;
  confirmed: boolean;
} {
  const rules = RULES.filter((entry) => entry.effectiveFrom <= month).at(-1);
  if (!rules) throw new PayrollError('no_rules');
  return { rules, confirmed: month <= rules.reviewedThrough };
}

/** Finds the rules a stored payslip was calculated with. */
export function findPayrollRules(id: string): PayrollRules | undefined {
  return RULES.find((entry) => entry.id === id || entry.compatibleWith.includes(id));
}
