import {
  calculatePay,
  resolvePayrollRules,
  verifySnapshot,
  type PayInput,
  type PayslipSnapshot,
} from '@nawba/shared';
import { monthlyIrg } from './calculation';

/** Frozen copy of the formula used before the rules moved to a data file. */
function frozenIrg(taxable: number, relief: boolean) {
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

function frozenPay(input: PayInput, minutes: number) {
  const overtime = Math.round(
    (input.base * (minutes / 60) * (1 + input.premium / 100)) / 173.33,
  );
  const gross = input.base - input.absence + input.bonus + overtime;
  const cnas = Math.round((gross * 9) / 100);
  const taxable = gross - cnas;
  const irg = frozenIrg(taxable, input.relief);
  return {
    minutes,
    overtime,
    gross,
    cnas,
    taxable,
    irg,
    net: taxable - irg - input.advance,
    employerContribution: Math.round(gross / 4),
    socialWorks: Math.round(gross / 200),
  };
}

/** Small seeded generator: failures are reproducible. */
function sequence(seed: number) {
  let state = seed;
  return (minimum: number, maximum: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return minimum + Math.floor((state / 2 ** 32) * (maximum - minimum + 1));
  };
}

const { rules } = resolvePayrollRules('2026-01');

function expectSame(input: PayInput, minutes: number) {
  const frozen = frozenPay(input, minutes);
  const current = calculatePay(input, { rules, minutes });
  expect(current).toEqual({ ...frozen, proratedBase: input.base });
  const legacy = {
    ...input,
    ...frozen,
    rules: 'DZ-2026-monthly-v1',
    name: 'Test',
    number: 'T-1',
    employer: 'Test',
  } satisfies PayslipSnapshot;
  expect(verifySnapshot(legacy).status).toBe('match');
}

it('gives the same tax for every 10 DA step up to 500,000 DA', () => {
  const different: number[] = [];
  for (let taxable = 0; taxable <= 50_000_000; taxable += 1000) {
    for (const relief of [false, true])
      if (monthlyIrg(taxable, relief) !== frozenIrg(taxable, relief))
        different.push(taxable);
  }
  expect(different).toEqual([]);
});

it('gives the same payslip for 20,000 random inputs', () => {
  const next = sequence(20_260_101);
  for (let index = 0; index < 20_000; index += 1) {
    const base = next(2_400_000, index % 2 ? 20_000_000 : 1_000_000_000);
    const input = {
      base,
      bonus: next(0, 5_000_000),
      absence: next(0, Math.floor(base / 4)),
      advance: next(0, Math.floor(base / 4)),
      premium: next(50, 500),
      relief: next(0, 1) === 1,
    };
    expectSame(input, next(0, 6_000));
  }
});

it('keeps the historical rounding when overtime falls on half a centime', () => {
  for (let factor = 139; factor < 2_139; factor += 1)
    for (const [minutes, premium] of [[30, 51], [10, 53], [150, 77]] as const)
      expectSame(
        { base: factor * 17_333, bonus: 0, absence: 0, advance: 0, premium, relief: false },
        minutes,
      );
});
