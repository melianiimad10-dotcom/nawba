import type { ReactNode } from 'react';
import type { Fraction, IrgDetail as Detail, IrgRules } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { explainCopy } from './explain-copy';
import { payrollMoney, payrollNumber } from './format';

const fraction = ({ numerator, denominator }: Fraction) => `${numerator}/${denominator}`;

/** One step of the income tax: what it is, then its amount. */
function Step({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}

/** Income tax step by step: brackets, abatement, then smoothing. */
export function IrgDetail({ detail, rules, locale }: { detail: Detail; rules: IrgRules; locale: Locale }) {
  const t = explainCopy[locale].irg;
  const money = payrollMoney(locale);
  const number = payrollNumber(locale);
  const income = <Step label={t.income} value={money(detail.income)} />;
  if (detail.exempt)
    return (
      <dl className="pay-steps">
        {income}
        <Step label={`${t.exempt} ${money(rules.exemptUpTo)}`} value={money(detail.tax)} />
      </dl>
    );
  const { smoothing } = detail;
  const { rate, minimum, maximum } = rules.abatement;
  return (
    <dl className="pay-steps">
      {income}
      <TaxBrackets detail={detail} locale={locale} />
      <Step label={t.before} value={money(detail.beforeAbatement)} />
      <Step
        label={
          <>
            {t.abatement} <bdi dir="ltr">{number(rate / 100)} %</bdi>
            <br />
            <bdi dir="ltr">
              {number(minimum / 100)} – {number(maximum / 100)}
            </bdi>
          </>
        }
        value={
          <bdi dir="ltr">
            − <bdi>{money(detail.abatement)}</bdi>
          </bdi>
        }
      />
      <Step label={t.after} value={money(detail.afterAbatement)} />
      {smoothing && (
        <Step
          label={`${t.smoothing} ${money(smoothing.below)}`}
          value={
            <bdi dir="ltr">
              × {fraction(smoothing.multiplier)} − {fraction(smoothing.subtractDinars)}
            </bdi>
          }
        />
      )}
      <Step label={t.result} value={money(detail.tax)} />
    </dl>
  );
}

function TaxBrackets({ detail, locale }: { detail: Detail; locale: Locale }) {
  const t = explainCopy[locale].irg;
  const money = payrollMoney(locale);
  const number = payrollNumber(locale);
  return (
    <>
      {detail.brackets
        .filter((step) => step.amount > 0)
        .map((step) => (
          <Step
            key={step.from}
            label={
              <>
                <bdi dir="ltr">
                  {number(step.from / 100)}
                  {step.upTo ? ` – ${number(step.upTo / 100)}` : ''}
                </bdi>{' '}
                {step.upTo ? '' : t.above}
                <br />
                <bdi dir="ltr">
                  <bdi>{money(step.amount)}</bdi> × {number(step.rate / 100)} %
                </bdi>
              </>
            }
            value={money(step.tax)}
          />
        ))}
    </>
  );
}
