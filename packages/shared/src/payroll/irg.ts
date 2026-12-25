import type { IrgBracketStep, IrgDetail, IrgRules, IrgSmoothing } from './types';

const FULL_RATE = 10_000;

function bracketSteps(income: number, rules: IrgRules): IrgBracketStep[] {
  let from = 0;
  return rules.brackets.map(({ upTo, rate }) => {
    const amount = Math.max(0, Math.min(income, upTo ?? Infinity) - from);
    const step = { from, upTo, rate, amount, tax: (amount * rate) / FULL_RATE };
    from = upTo ?? from;
    return step;
  });
}

/** Rounds `tax × a/b − c/d` with a single division, half up to the tax step. */
function smooth(tax: number, step: number, rule: IrgSmoothing) {
  const { multiplier: m, subtractDinars: s } = rule;
  const numerator =
    tax * m.numerator * s.denominator - s.numerator * 100 * m.denominator;
  return Math.round(numerator / (m.denominator * s.denominator * step)) * step;
}

/** Calculates the monthly IRG in centimes and keeps every intermediate value. */
export function explainIrg(
  taxable: number,
  relief: boolean,
  rules: IrgRules,
): IrgDetail {
  const income = Math.floor(taxable / rules.incomeStep) * rules.incomeStep;
  const exempt = income <= rules.exemptUpTo;
  const brackets = bracketSteps(income, rules);
  const beforeAbatement = brackets.reduce((sum, step) => sum + step.tax, 0);
  const { rate, minimum, maximum } = rules.abatement;
  const abatement = Math.min(
    maximum,
    Math.max(minimum, (beforeAbatement * rate) / FULL_RATE),
  );
  const afterAbatement = beforeAbatement - abatement;
  const rule = relief ? rules.smoothing.relief : rules.smoothing.general;
  const smoothing = !exempt && income < rule.below ? rule : null;
  const rounded = smoothing
    ? smooth(afterAbatement, rules.taxStep, smoothing)
    : Math.round(afterAbatement / rules.taxStep) * rules.taxStep;
  return {
    income,
    exempt,
    brackets,
    beforeAbatement,
    abatement,
    afterAbatement,
    smoothing,
    tax: exempt ? 0 : Math.max(0, rounded),
  };
}
