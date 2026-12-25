import {
  calculatePay,
  explainPay,
  findPayrollRules,
  paidCalendarDays,
  payrollMonth,
  resolvePayrollRules,
  verifySnapshot,
  type PayContext,
  type PayInput,
  type PayslipSnapshot,
} from '@nawba/shared';

const { rules } = resolvePayrollRules('2026-01');
const input: PayInput = {
  base: 6_000_000,
  bonus: 500_000,
  absence: 100_000,
  advance: 200_000,
  premium: 50,
  relief: false,
};

function slip(
  change: Partial<PayInput> = {},
  context: Partial<PayContext> = {},
): PayslipSnapshot {
  const amounts = { ...input, workRate: 100, ...change };
  const full = { rules, minutes: 90, paidDays: 30, daysInMonth: 30, ...context };
  return {
    ...amounts,
    ...calculatePay(amounts, full),
    paidDays: full.paidDays,
    daysInMonth: full.daysInMonth,
    rules: rules.id,
    name: 'Test',
    number: 'T-1',
    employer: 'Test',
  };
}

describe('rules', () => {
  it('flags months after the last review and refuses months before the first', () => {
    expect(resolvePayrollRules('2026-12').confirmed).toBe(true);
    expect(resolvePayrollRules('2027-01')).toEqual({ rules, confirmed: false });
    expect(() => resolvePayrollRules('2025-12')).toThrow('No payroll rules');
  });

  it('accepts payroll months from 2026-01 to 2099-12', () => {
    const accepted = ['2026-01', '2027-01', '2030-06', '2099-12'];
    const refused = ['2025-12', '2026-13', '2100-01', '2026-00'];
    expect(accepted.every((m) => payrollMonth.safeParse(m).success)).toBe(true);
    expect(refused.some((m) => payrollMonth.safeParse(m).success)).toBe(false);
  });

  it('reads payslips issued under the first rules id', () => {
    expect(findPayrollRules('DZ-2026-monthly-v1')).toBe(rules);
    expect(findPayrollRules('other')).toBeUndefined();
  });
});

describe('part-time work and partial months', () => {
  it('prorates the base only, not the overtime hour', () => {
    const half = slip({ workRate: 50 });
    expect(half.proratedBase).toBe(3_000_000);
    expect(half.overtime).toBe(slip().overtime);
  });

  it('combines the work rate and the paid days with one rounding', () => {
    const pay = slip({ workRate: 80, absence: 0 }, { paidDays: 17, daysInMonth: 31 });
    expect(pay.proratedBase).toBe(Math.round((6_000_000 * 80 * 17) / 3100));
  });

  it.each([
    [{ workRate: 49 }, 'part-time range'],
    [{ workRate: 101 }, 'part-time range'],
    [{ base: 2_399_999 }, 'minimum wage'],
    [{ premium: 49 }, 'legal minimum'],
    [{ workRate: 50, absence: 3_000_001 }, 'Absence exceeds'],
  ])('refuses %o', (change, message) => {
    expect(() => slip(change)).toThrow(message);
  });

  it.each([
    ['2026-11', '2025-01-01', 30, 30],
    ['2026-11', '2026-11-01', 30, 30],
    ['2026-11', '2026-11-16', 15, 30],
    ['2026-12', '2026-12-31', 1, 31],
    ['2028-02', '2028-02-15', 15, 29],
    ['2026-11', '2026-12-01', 0, 30],
  ])('counts paid days in %s from %s', (month, start, paidDays, daysInMonth) => {
    expect(paidCalendarDays(month, start)).toEqual({ paidDays, daysInMonth });
  });
});

describe('explanation', () => {
  it('lists the lines in payslip order and cites calculated ones', () => {
    const lines = explainPay(slip(), rules);
    expect(lines.map((line) => line.key)).toEqual([
      'base', 'bonus', 'overtime', 'absence', 'gross', 'cnas', 'taxable',
      'irg', 'advance', 'net', 'employerContribution', 'socialWorks',
    ]);
    const cnas = lines.find((line) => line.key === 'cnas');
    expect(cnas?.formula).toContainEqual({ key: 'cnasRate', unit: 'percent', value: 9 });
    expect(cnas?.sources[0]?.source).toContain('CLEISS');
  });

  it('adds the prorated base with its convention', () => {
    const lines = explainPay(slip({ workRate: 75 }, { paidDays: 10 }), rules);
    const prorated = lines.find((line) => line.key === 'proratedBase');
    expect(prorated?.sources.map((s) => s.status)).toEqual(['verified', 'to_confirm']);
    expect(prorated?.formula).toContainEqual({ key: 'days', unit: 'days', value: 10, of: 30 });
  });

  it('details brackets, abatement and smoothing down to the withheld tax', () => {
    const pay = slip({ base: 3_600_000, bonus: 0, absence: 0, advance: 0 }, { minutes: 0 });
    const irg = explainPay(pay, rules).find((line) => line.key === 'irg')?.irg;
    expect(irg).toMatchObject({
      income: 3_276_000,
      beforeAbatement: 293_480,
      abatement: 117_392,
      afterAbatement: 176_088,
      smoothing: { below: 3_500_000 },
      tax: pay.irg,
    });
  });
});

describe('verification', () => {
  it('accepts an untouched payslip and pinpoints a changed line', () => {
    const pay = slip();
    expect(verifySnapshot(pay).status).toBe('match');
    const result = verifySnapshot({ ...pay, irg: pay.irg + 1 });
    expect(result.status).toBe('mismatch');
    expect(result.lines.filter((line) => !line.ok)).toEqual([
      { key: 'irg', stored: pay.irg + 1, computed: pay.irg, ok: false },
    ]);
  });

  it('checks paid days against the hiring date', () => {
    const pay = {
      ...slip({}, { paidDays: 10 }),
      month: '2026-11',
      startDate: '2026-11-16',
    };
    const wrong = verifySnapshot(pay).lines.filter((line) => !line.ok);
    expect(wrong).toEqual([
      { key: 'paidDays', stored: 10, computed: 15, ok: false },
    ]);
  });

  it('says when it cannot verify instead of reporting success', () => {
    expect(verifySnapshot({ ...slip(), rules: 'other' })).toMatchObject({
      status: 'unverifiable',
      reason: 'unknown_rules',
    });
    expect(verifySnapshot({ ...slip(), base: 1 })).toMatchObject({
      status: 'unverifiable',
      reason: 'invalid_amounts',
    });
  });
});
