import { BadRequestException } from '@nestjs/common';
import type { PayrollDraft } from '@workforce/shared';

// Money is stored in centimes. The DGI table advances in 10 DA steps
// and publishes withholding to the nearest tenth of a dinar.
export function monthlyIrg(taxable: number, relief: boolean) {
  const income = Math.floor(taxable / 1000) * 10;
  if (income <= 30000) return 0;
  const brackets = [
    [20000, 0],
    [40000, 0.23],
    [80000, 0.27],
    [160000, 0.3],
    [320000, 0.33],
    [Infinity, 0.35],
  ];
  let lower = 0;
  let tax = 0;
  for (const [upper, rate] of brackets) {
    tax += Math.max(0, Math.min(income, upper) - lower) * rate;
    lower = upper;
  }
  tax -= Math.min(1500, Math.max(1000, tax * 0.4));
  if (relief && income < 42500) tax = (tax * 93) / 61 - 81213 / 41;
  if (!relief && income < 35000) tax = (tax * 137) / 51 - 27925 / 8;
  return Math.max(0, Math.round(tax * 10) * 10);
}

export function calculatePay(input: PayrollDraft, minutes: number) {
  if (input.absence > input.base)
    throw new BadRequestException('Absence exceeds base salary');
  const overtime = Math.round(
    (input.base * (minutes / 60) * (1 + input.premium / 100)) / 173.33,
  );
  const gross = input.base - input.absence + input.bonus + overtime;
  const cnas = Math.round((gross * 9) / 100);
  const taxable = gross - cnas;
  const irg = monthlyIrg(taxable, input.relief);
  const net = taxable - irg - input.advance;
  if (net < 0) throw new BadRequestException('Advance exceeds available pay');
  return {
    minutes,
    overtime,
    gross,
    cnas,
    taxable,
    irg,
    net,
    employerContribution: Math.round(gross / 4),
    socialWorks: Math.round(gross / 200),
  };
}
