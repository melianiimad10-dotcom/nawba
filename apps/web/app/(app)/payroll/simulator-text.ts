import type { ExplainedLine, IrgDetail } from '@nawba/shared';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { simulatorCopy } from './simulator-copy';
import {
  taxSlices,
  type FlowKey,
  type FlowMode,
  type PartKey,
  type Simulation,
  type TaxSlice,
} from './simulator-flow';

const LATIN: Record<Locale, string> = { fr: 'fr', ar: 'ar-u-nu-latn', en: 'en' };

/** Numbers in dinars. Centimes appear only when there are some. */
export function simulatorNumbers(locale: Locale) {
  const whole = new Intl.NumberFormat(LATIN[locale], { maximumFractionDigits: 0 });
  const exact = new Intl.NumberFormat(LATIN[locale], { minimumFractionDigits: 2 });
  const rate = new Intl.NumberFormat(LATIN[locale], { maximumFractionDigits: 1 });
  return {
    amount: (centimes: number) =>
      (centimes % 100 === 0 ? whole : exact).format(centimes / 100),
    percent: (share: number) => rate.format(share * 100),
  };
}

export interface FlowText {
  name: string;
  short: string;
  amount: string;
  share: string;
  percent: string;
  /** Always written left to right. */
  formula: string | null;
  notes: string[];
  line: ExplainedLine | undefined;
}

interface TextContext {
  simulation: Simulation;
  mode: FlowMode;
  total: number;
  locale: Locale;
}

/** Name, amount, share and calculation of any part of the diagram. */
export function describePart(key: FlowKey, amount: number, context: TextContext): FlowText {
  const { simulation, mode, total, locale } = context;
  const t = simulatorCopy[locale];
  const numbers = simulatorNumbers(locale);
  const base = {
    amount: `${numbers.amount(amount)} ${t.unit}`,
    percent: `${numbers.percent(amount / total)} %`,
    share: interpolate(t.ofTotal[mode], { percent: numbers.percent(amount / total) }),
  };
  const slice = taxSlices(simulation).find((entry) => entry.key === key);
  if (slice) return { ...base, ...describeSlice(slice, locale), line: undefined };
  const part = key as PartKey;
  const line = simulation.lines.get(part);
  return {
    ...base,
    name: t.parts[part],
    short: t.short[part],
    formula: part === 'cost' ? costFormula(simulation, locale) : lineFormula(line, locale),
    notes: [
      ...(part === 'gross' ? [t.entered] : []),
      ...(part === 'irg' && simulation.irg.exempt ? [t.exempt] : []),
    ],
    line,
  };
}

function describeSlice({ step, tax }: TaxSlice, locale: Locale) {
  const t = simulatorCopy[locale];
  const { amount: dinars, percent } = simulatorNumbers(locale);
  const name = interpolate(t.slice, { rate: percent(step.rate / 10_000) });
  const span =
    step.upTo === null
      ? interpolate(t.sliceAbove, { from: dinars(step.from) })
      : interpolate(t.sliceRange, { from: dinars(step.from), to: dinars(step.upTo) });
  return {
    name,
    short: name,
    formula: `${dinars(step.amount)} × ${percent(step.rate / 10_000)} % = ${dinars(step.tax)}`,
    notes: [span, interpolate(t.sliceTax, { tax: `${dinars(tax)} ${t.unit}` })],
  };
}

/** Last step of the tax: the abatement, or the smoothing of low incomes. */
function taxFormula(irg: IrgDetail, locale: Locale): string | null {
  if (irg.exempt) return null;
  const { amount } = simulatorNumbers(locale);
  const { smoothing: rule } = irg;
  if (!rule)
    return `${amount(irg.beforeAbatement)} − ${amount(irg.abatement)} = ${amount(irg.tax)}`;
  const { multiplier, subtractDinars } = rule;
  return `${amount(irg.afterAbatement)} × ${multiplier.numerator}/${multiplier.denominator} − ${subtractDinars.numerator}/${subtractDinars.denominator} = ${amount(irg.tax)}`;
}

function costFormula({ pay }: Simulation, locale: Locale): string {
  const { amount } = simulatorNumbers(locale);
  const parts = [pay.gross, pay.employerContribution, pay.socialWorks];
  const total = parts.reduce((sum, value) => sum + value, 0);
  return `${parts.map(amount).join(' + ')} = ${amount(total)}`;
}

/** The engine's own formula. Terms of zero are left out: there is no bonus here. */
function lineFormula(line: ExplainedLine | undefined, locale: Locale): string | null {
  if (line?.irg) return taxFormula(line.irg, locale);
  if (!line || line.key === 'gross' || line.formula.length === 0) return null;
  const { amount } = simulatorNumbers(locale);
  const terms: string[] = [];
  let operator = '';
  for (const token of line.formula) {
    if ('operator' in token) {
      operator = token.operator;
    } else if (token.value !== 0 || terms.length === 0) {
      const value = token.unit === 'money' ? amount(token.value) : `${amount(token.value * 100)} %`;
      terms.push(terms.length ? `${operator} ${value}` : value);
    }
  }
  return `${terms.join(' ')} = ${amount(line.result)}`;
}
