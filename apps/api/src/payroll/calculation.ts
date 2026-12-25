import { BadRequestException } from '@nestjs/common';
import {
  calculatePay as calculate,
  explainIrg,
  PayrollError,
  resolvePayrollRules,
  type PayInput,
  type PayResult,
} from '@nawba/shared';

/** Monthly IRG in centimes under the 2026 rules. */
export function monthlyIrg(taxable: number, relief: boolean) {
  const { rules } = resolvePayrollRules('2026-01');
  return explainIrg(taxable, relief, rules.irg).tax;
}

/** Runs the shared engine for a month; a refused amount becomes an HTTP 400. */
export function calculatePay(
  input: PayInput & { month: string },
  minutes: number,
  days?: { paidDays: number; daysInMonth: number },
): PayResult {
  try {
    const { rules } = resolvePayrollRules(input.month);
    return calculate(input, { rules, minutes, ...days });
  } catch (error) {
    if (error instanceof PayrollError)
      throw new BadRequestException(error.message);
    throw error;
  }
}
