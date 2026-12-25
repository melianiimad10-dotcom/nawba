import type { ExplainedLine, IrgBracketStep, IrgDetail, PayResult, PayrollRules } from '@nawba/shared';
import { calculatePay, explainPay, resolvePayrollRules } from '@nawba/shared/dist/payroll';

/** Whose money is the whole: the gross salary, or everything the employer pays. */
export type FlowMode = 'employee' | 'employer';
export type PartKey =
  | 'cost'
  | 'gross'
  | 'taxable'
  | 'net'
  | 'irg'
  | 'cnas'
  | 'employerContribution'
  | 'socialWorks';
export type FlowKey = PartKey | `slice${number}`;

export interface Simulation {
  pay: PayResult;
  rules: PayrollRules;
  lines: Map<string, ExplainedLine>;
  irg: IrgDetail;
}

export interface TaxSlice {
  key: `slice${number}`;
  step: IrgBracketStep;
  /** Taxable income in this bracket. All slices add up to the taxable income. */
  amount: number;
  /** Share of the IRG really withheld. All shares add up to the IRG. */
  tax: number;
}

export interface FlowNode {
  key: FlowKey;
  amount: number;
}
export interface FlowLink extends FlowNode {
  from: FlowKey;
}
export interface Flow {
  total: number;
  /** Nodes from left to right, top to bottom. `through` marks a band passing by. */
  columns: (FlowNode & { through: boolean })[][];
  links: FlowLink[];
}

/** One full month at this gross salary, by the engine that makes the payslips. */
export function simulate(gross: number, month: string): Simulation {
  const { rules, confirmed } = resolvePayrollRules(month);
  const input = { base: gross, bonus: 0, absence: 0, advance: 0, premium: 50, relief: false };
  const pay = calculatePay(input, { rules, minutes: 0 });
  const snapshot = { ...input, ...pay, rules: rules.id, rulesConfirmed: confirmed, name: '', number: '', employer: '' };
  const lines = new Map(explainPay(snapshot, rules).map((line) => [line.key, line]));
  const irg = lines.get('irg')?.irg;
  if (!irg) throw new Error('The payroll engine did not explain the income tax');
  return { pay, rules, lines, irg };
}

/** Splits whole centimes in proportion, without losing or creating any. */
export function splitExactly(amount: number, weights: number[]): number[] {
  const sum = weights.reduce((total, weight) => total + weight, 0);
  if (sum === 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (amount * weight) / sum);
  const parts = exact.map(Math.floor);
  const missing = amount - parts.reduce((total, part) => total + part, 0);
  exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, missing)
    .forEach(({ index }) => {
      parts[index] += 1;
    });
  return parts;
}

/**
 * Taxable income by bracket. The tax is what remains after the abatements,
 * shared between brackets in proportion to what each one charged.
 */
export function taxSlices({ pay, irg }: Pick<Simulation, 'pay' | 'irg'>): TaxSlice[] {
  const steps = irg.brackets.filter(({ amount }) => amount > 0);
  const taxes = splitExactly(pay.irg, steps.map(({ tax }) => tax));
  return steps.map((step, index) => ({
    key: `slice${index}`,
    step,
    // The few dinars that the tax base drops when it is rounded down.
    amount: step.amount + (index === steps.length - 1 ? pay.taxable - irg.income : 0),
    tax: taxes[index],
  }));
}

/** Every amount from its origin to its destination. */
export function buildFlow(simulation: Pick<Simulation, 'pay' | 'irg'>, mode: FlowMode): Flow {
  const { pay } = simulation;
  const slices = taxSlices(simulation);
  const node = (key: FlowKey, amount: number) => ({ key, amount, through: false });
  const past = (key: FlowKey, amount: number) => ({ key, amount, through: true });
  const cnas = past('cnas', pay.cnas);
  const columns = [
    [node('gross', pay.gross)],
    [node('taxable', pay.taxable), cnas],
    [...slices.map(({ key, amount }) => node(key, amount)), cnas],
    [node('net', pay.net), node('irg', pay.irg), node('cnas', pay.cnas)],
  ];
  const all: FlowLink[] = [
    { from: 'gross', key: 'taxable', amount: pay.taxable },
    { from: 'gross', key: 'cnas', amount: pay.cnas },
    ...slices.map(({ key, amount }): FlowLink => ({ from: 'taxable', key, amount })),
    ...slices.flatMap(({ key, amount, tax }): FlowLink[] => [
      { from: key, key: 'net', amount: amount - tax },
      { from: key, key: 'irg', amount: tax },
    ]),
  ];
  const links = all.filter(({ amount }) => amount > 0);
  if (mode === 'employee') return { total: pay.gross, columns, links };

  const charges: FlowNode[] = [
    { key: 'employerContribution', amount: pay.employerContribution },
    { key: 'socialWorks', amount: pay.socialWorks },
  ];
  const total = charges.reduce((sum, { amount }) => sum + amount, pay.gross);
  const last = columns.length - 1;
  return {
    total,
    columns: [
      [node('cost', total)],
      ...columns.map((column, index) => [
        ...column,
        ...charges.map(({ key, amount }) => ({ key, amount, through: index < last })),
      ]),
    ],
    links: [
      { from: 'cost', key: 'gross', amount: pay.gross },
      ...charges.map((charge) => ({ from: 'cost' as const, ...charge })),
      ...links,
    ],
  };
}

/** Share of the whole that does not reach the employee's account. */
export function deductionRate({ pay }: Pick<Simulation, 'pay'>, mode: FlowMode): number {
  const total =
    mode === 'employee'
      ? pay.gross
      : pay.gross + pay.employerContribution + pay.socialWorks;
  return 1 - pay.net / total;
}
