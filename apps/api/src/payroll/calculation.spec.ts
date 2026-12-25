import { calculatePay, monthlyIrg } from './calculation';
import type { PayrollDraft } from '@nawba/shared';

const sample: PayrollDraft = {
  employeeId: 'example',
  month: '2026-11',
  revision: 0,
  base: 5000000,
  absence: 0,
  bonus: 0,
  advance: 0,
  premium: 50,
  relief: false,
  workRate: 100,
};

// Published DGI table, general and additional-relief columns (dinars).
it.each([
  [30000, 0, 0],
  [30010, 7.7, 4.7],
  [34990, 2066.3, 1173],
  [35000, 2070, 1175.1],
  [35020, 2072.8, 1179.3],
  [42500, 3775, 3775],
  [45500, 4585, 4585],
])('matches the DGI row for %d DA', (income, general, special) => {
  expect(monthlyIrg(income * 100 + 999, false)).toBe(Math.round(general * 100));
  expect(monthlyIrg(income * 100 + 999, true)).toBe(Math.round(special * 100));
});
it('reconciles a full monthly salary in centimes', () => {
  expect(calculatePay(sample, 0)).toMatchObject({
    net: 4091500,
    cnas: 450000,
    irg: 458500,
    employerContribution: 1250000,
    socialWorks: 25000,
  });
});
it('applies approved overtime and distinguishes absence from a net advance', () => {
  const result = calculatePay(
    {
      ...sample,
      base: 5199900,
      absence: 100000,
      bonus: 100000,
      advance: 25000,
    },
    120,
  );
  expect(result.overtime).toBe(90000);
  expect(result.gross).toBe(5289900);
  expect(result.net).toBe(result.gross - result.cnas - result.irg - 25000);
});
it('rejects a negative paycheck', () => {
  expect(() => calculatePay({ ...sample, advance: sample.base }, 0)).toThrow();
});
