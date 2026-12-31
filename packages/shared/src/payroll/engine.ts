import { explainIrg } from './irg';
import { PayrollError } from './rules';
import type { PayContext, PayInput, PayResult, PayrollRules } from './types';

const FULL_RATE = 10_000;

function share(amount: number, basisPoints: number) {
  return Math.round((amount * basisPoints) / FULL_RATE);
}

function assertLegalInput(input: PayInput, workRate: number, rules: PayrollRules) {
  if (input.base < rules.minimumWage.monthly)
    throw new PayrollError('base_below_minimum');
  if (
    !Number.isInteger(workRate) ||
    workRate < rules.partTime.minimumPercent ||
    workRate > 100
  )
    throw new PayrollError('invalid_work_rate');
  if (input.premium < rules.overtime.minimumPremiumPercent)
    throw new PayrollError('premium_below_minimum');
}

/**
 * Overtime uses the full-time hourly wage, so part-time work or a late start
 * never lowers it. The order of operations is part of the contract: payslips
 * already issued must recompute to the same centime.
 */
function overtimePay(input: PayInput, minutes: number, rules: PayrollRules) {
  const { numerator, denominator } = rules.legalMonthlyHours;
  return Math.round(
    (input.base * (minutes / 60) * (1 + input.premium / 100)) /
      (numerator / denominator),
  );
}

/** Calculates one monthly payslip. All amounts are integer centimes. */
export function calculatePay(input: PayInput, context: PayContext): PayResult {
  const { rules, minutes, daysInMonth = 1, paidDays = daysInMonth } = context;
  const workRate = input.workRate ?? 100;
  assertLegalInput(input, workRate, rules);
  if (!(paidDays >= 1 && paidDays <= daysInMonth))
    throw new PayrollError('invalid_days');
  const proratedBase = Math.round(
    (input.base * workRate * paidDays) / (100 * daysInMonth),
  );
  if (input.absence > proratedBase)
    throw new PayrollError('absence_exceeds_base');
  const overtime = overtimePay(input, minutes, rules);
  const gross = proratedBase - input.absence + input.bonus + overtime;
  const cnas = share(gross, rules.cnas.employeeRate);
  const taxable = gross - cnas;
  const irg = explainIrg(taxable, input.relief, rules.irg).tax;
  const net = taxable - irg - input.advance;
  if (net < 0) throw new PayrollError('advance_exceeds_pay');
  return {
    minutes,
    proratedBase,
    overtime,
    gross,
    cnas,
    taxable,
    irg,
    net,
    employerContribution: share(gross, rules.cnas.employerRate),
    socialWorks: share(gross, rules.cnas.socialWorksRate),
  };
}
