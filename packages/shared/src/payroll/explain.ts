import type { PayslipSnapshot } from '../schemas/payroll';
import { explainIrg } from './irg';
import { completeSnapshot, isProrated, type CompleteSnapshot } from './snapshot';
import type {
  ExplainedLine,
  FormulaToken,
  PayLineKey,
  PayOperandKey,
  PayrollRules,
  RuleSource,
} from './types';

type Operator = Extract<FormulaToken, { operator: string }>['operator'];

const op = (operator: Operator): FormulaToken => ({ operator });
const money = (key: PayOperandKey, value: number): FormulaToken => ({
  key,
  unit: 'money',
  value,
});
const percent = (key: PayOperandKey, value: number): FormulaToken => ({
  key,
  unit: 'percent',
  value,
});
const line = (
  key: PayLineKey,
  result: number,
  formula: FormulaToken[] = [],
  sources: RuleSource[] = [],
): ExplainedLine => ({ key, result, formula, sources });
const cite = ({ source, url, status }: RuleSource): RuleSource => ({
  source,
  url,
  status,
});

function proratedLine(s: CompleteSnapshot, rules: PayrollRules) {
  const partTime = s.workRate !== 100;
  const partial = s.paidDays !== s.daysInMonth;
  const formula = [money('base', s.base)];
  if (partTime) formula.push(op('×'), percent('workRate', s.workRate));
  if (partial)
    formula.push(op('×'), {
      key: 'days',
      unit: 'days',
      value: s.paidDays,
      of: s.daysInMonth,
    });
  return line('proratedBase', s.proratedBase, formula, [
    ...(partTime ? [cite(rules.partTime)] : []),
    ...(partial ? [cite(rules.proration)] : []),
  ]);
}

function earningLines(s: CompleteSnapshot, rules: PayrollRules): ExplainedLine[] {
  const prorated = isProrated(s);
  const hours = rules.legalMonthlyHours;
  return [
    line('base', s.base, [], [cite(rules.minimumWage)]),
    ...(prorated ? [proratedLine(s, rules)] : []),
    line('bonus', s.bonus),
    line(
      'overtime',
      s.overtime,
      [
        money('base', s.base),
        op('÷'),
        {
          key: 'monthlyHours',
          unit: 'hours',
          value: hours.numerator / hours.denominator,
        },
        op('×'),
        { key: 'minutes', unit: 'minutes', value: s.minutes },
        op('×'),
        percent('premium', 100 + s.premium),
      ],
      [cite(rules.overtime), cite(hours)],
    ),
    line('absence', s.absence),
    line('gross', s.gross, [
      money(prorated ? 'proratedBase' : 'base', s.proratedBase),
      op('−'),
      money('absence', s.absence),
      op('+'),
      money('bonus', s.bonus),
      op('+'),
      money('overtime', s.overtime),
    ]),
  ];
}

function rateLine(
  key: PayLineKey,
  result: number,
  gross: number,
  rate: [PayOperandKey, number],
  source: RuleSource,
) {
  return line(
    key,
    result,
    [money('gross', gross), op('×'), percent(rate[0], rate[1] / 100)],
    [cite(source)],
  );
}

/** Explains every payslip line, in payslip order, with its numbers and source. */
export function explainPay(
  snapshot: PayslipSnapshot,
  rules: PayrollRules,
): ExplainedLine[] {
  const s = completeSnapshot(snapshot);
  const { cnas } = rules;
  const irgSources = [cite(rules.irg), cite(rules.irgRounding)];
  if (s.paidDays !== s.daysInMonth) irgSources.push(cite(rules.irgPartialMonth));
  return [
    ...earningLines(s, rules),
    rateLine('cnas', s.cnas, s.gross, ['cnasRate', cnas.employeeRate], cnas),
    line('taxable', s.taxable, [
      money('gross', s.gross),
      op('−'),
      money('cnas', s.cnas),
    ]),
    {
      ...line('irg', s.irg, [], irgSources),
      irg: explainIrg(s.taxable, s.relief, rules.irg),
    },
    line('advance', s.advance),
    line('net', s.net, [
      money('taxable', s.taxable),
      op('−'),
      money('irg', s.irg),
      op('−'),
      money('advance', s.advance),
    ]),
    rateLine(
      'employerContribution',
      s.employerContribution,
      s.gross,
      ['employerRate', cnas.employerRate],
      cnas,
    ),
    rateLine(
      'socialWorks',
      s.socialWorks,
      s.gross,
      ['socialWorksRate', cnas.socialWorksRate],
      cnas,
    ),
  ];
}
