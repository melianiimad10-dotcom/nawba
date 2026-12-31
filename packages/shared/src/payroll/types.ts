/** Where a rule comes from, and whether that text was actually checked. */
export interface RuleSource {
  source: string;
  url: string | null;
  status: 'verified' | 'to_confirm';
}

/** Exact fraction, so that no coefficient is stored as a rounded decimal. */
export interface Fraction {
  numerator: number;
  denominator: number;
}

export interface IrgSmoothing {
  below: number;
  multiplier: Fraction;
  subtractDinars: Fraction;
}

export interface IrgRules extends RuleSource {
  exemptUpTo: number;
  incomeStep: number;
  taxStep: number;
  brackets: { upTo: number | null; rate: number }[];
  abatement: { rate: number; minimum: number; maximum: number };
  smoothing: { general: IrgSmoothing; relief: IrgSmoothing };
}

/** Readable payroll rules: money in centimes, rates in basis points. */
export interface PayrollRules {
  id: string;
  compatibleWith: string[];
  country: string;
  effectiveFrom: string;
  reviewedThrough: string;
  minimumWage: RuleSource & { monthly: number };
  legalMonthlyHours: RuleSource & Fraction;
  overtime: RuleSource & { minimumPremiumPercent: number };
  partTime: RuleSource & { minimumPercent: number };
  proration: RuleSource & { method: string };
  cnas: RuleSource & {
    employeeRate: number;
    employerRate: number;
    socialWorksRate: number;
  };
  irg: IrgRules;
  irgRounding: RuleSource;
  irgPartialMonth: RuleSource;
}

export interface PayInput {
  base: number;
  bonus: number;
  absence: number;
  advance: number;
  premium: number;
  relief: boolean;
  /** Share of the full-time duration, in percent. Defaults to 100. */
  workRate?: number;
}

export interface PayContext {
  rules: PayrollRules;
  /** Approved overtime minutes. */
  minutes: number;
  /** Both default to a full month. */
  paidDays?: number;
  daysInMonth?: number;
}

export interface PayResult {
  minutes: number;
  proratedBase: number;
  overtime: number;
  gross: number;
  cnas: number;
  taxable: number;
  irg: number;
  net: number;
  employerContribution: number;
  socialWorks: number;
}

export interface IrgBracketStep {
  from: number;
  upTo: number | null;
  rate: number;
  amount: number;
  tax: number;
}

/** Every intermediate value of the monthly income tax. */
export interface IrgDetail {
  income: number;
  exempt: boolean;
  brackets: IrgBracketStep[];
  beforeAbatement: number;
  abatement: number;
  afterAbatement: number;
  smoothing: IrgSmoothing | null;
  tax: number;
}

export type PayLineKey =
  | 'base'
  | 'proratedBase'
  | 'bonus'
  | 'overtime'
  | 'absence'
  | 'gross'
  | 'cnas'
  | 'taxable'
  | 'irg'
  | 'advance'
  | 'net'
  | 'employerContribution'
  | 'socialWorks';

export type PayOperandKey =
  | PayLineKey
  | 'workRate'
  | 'days'
  | 'minutes'
  | 'premium'
  | 'monthlyHours'
  | 'cnasRate'
  | 'employerRate'
  | 'socialWorksRate';

/** One symbol or one named number of a formula; the interface translates it. */
export type FormulaToken =
  | { operator: '+' | '−' | '×' | '÷' | '(' | ')' }
  | {
      key: PayOperandKey;
      unit: 'money' | 'percent' | 'hours' | 'minutes' | 'days';
      value: number;
      /** Denominator for `days`: calendar days in the month. */
      of?: number;
    };

export interface ExplainedLine {
  key: PayLineKey;
  /** Empty for an amount entered by the employer. */
  formula: FormulaToken[];
  result: number;
  sources: RuleSource[];
  irg?: IrgDetail;
}

export interface VerifiedLine {
  key: PayLineKey | 'paidDays' | 'daysInMonth';
  stored: number;
  computed: number;
  ok: boolean;
}

export type Verification =
  | { status: 'match' | 'mismatch'; lines: VerifiedLine[] }
  | { status: 'unverifiable'; lines: []; reason: 'unknown_rules' | 'invalid_amounts' };
