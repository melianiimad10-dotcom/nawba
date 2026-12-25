import type {
  ExplainedLine,
  FormulaToken,
  PayrollRules,
  PayslipSnapshot,
  RuleSource,
} from '@nawba/shared';
import { explainPay, findPayrollRules } from '@nawba/shared/dist/payroll';
import { Badge } from '@/components/ui/badge';
import type { Locale } from '@/lib/i18n/locales';
import { payrollCopy } from './copy';
import { explainCopy } from './explain-copy';
import { payrollMoney, payrollNumber } from './format';
import { IrgDetail } from './irg-detail';
import './payslip-lines.css';

type Operand = Extract<FormulaToken, { key: string }>;

const PLAIN_LINES = [
  'base',
  'bonus',
  'overtime',
  'absence',
  'gross',
  'cnas',
  'taxable',
  'irg',
  'advance',
  'net',
  'employerContribution',
  'socialWorks',
] as const;

/** Lines to show; without known rules only the stored amounts remain. */
function payslipLines(snapshot: PayslipSnapshot, rules?: PayrollRules) {
  if (rules) return explainPay(snapshot, rules);
  return PLAIN_LINES.map((key): ExplainedLine => ({
    key,
    result: snapshot[key],
    formula: [],
    sources: [],
  }));
}

function operandLabel(token: Operand, locale: Locale) {
  const labels: Record<string, string> = {
    ...payrollCopy[locale],
    ...explainCopy[locale].operands,
  };
  return labels[token.key];
}

function operandValue(token: Operand, locale: Locale) {
  const t = explainCopy[locale];
  const number = payrollNumber(locale);
  switch (token.unit) {
    case 'money':
      return payrollMoney(locale)(token.value);
    case 'percent':
      return `${number(token.value)} %`;
    case 'days':
      return `${number(token.value)} / ${number(token.of ?? token.value)}`;
    case 'hours':
      return `${number(token.value)} ${t.hours}`;
    case 'minutes':
      return `${number(token.value / 60)} ${t.hours} (${number(token.value)} ${t.minutes})`;
  }
}

/** The formula with its real numbers, always written left to right. */
function Formula({ line, locale }: { line: ExplainedLine; locale: Locale }) {
  return (
    <p className="pay-formula" dir="ltr">
      {line.formula.map((token, index) =>
        'operator' in token ? (
          <span key={index}>{token.operator}</span>
        ) : (
          <span key={index} className="pay-term">
            <small dir="auto">{operandLabel(token, locale)}</small>
            <bdi dir={token.unit === 'days' ? 'ltr' : undefined}>
              {operandValue(token, locale)}
            </bdi>
          </span>
        ),
      )}
      <strong className="pay-result">
        = <bdi>{payrollMoney(locale)(line.result)}</bdi>
      </strong>
    </p>
  );
}

/** Legal texts are quoted in French, the language of the cited documents. */
function Sources({
  sources,
  locale,
}: {
  sources: RuleSource[];
  locale: Locale;
}) {
  const t = explainCopy[locale];
  return sources.map(({ source, url, status }) => (
    <p key={source} className="pay-source">
      <span>{t.source} · </span>
      <bdi lang="fr">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer">
            {source}
          </a>
        ) : (
          source
        )}
      </bdi>{' '}
      {status === 'to_confirm' && <Badge tone="warning">{t.toConfirm}</Badge>}
    </p>
  ));
}

/** Payslip amounts; each line opens on its formula, numbers and source. */
export function PayslipLines({
  snapshot,
  locale,
}: {
  snapshot: PayslipSnapshot;
  locale: Locale;
}) {
  const t = payrollCopy[locale];
  const how = explainCopy[locale];
  const money = payrollMoney(locale);
  const rules = findPayrollRules(snapshot.rules);
  return (
    <>
      {snapshot.rulesConfirmed === false && (
        <p className="pay-warning">{t.rulesUnconfirmed}</p>
      )}
      <ul className="pay-lines">
        {payslipLines(snapshot, rules).map((line) => (
          <li key={line.key}>
            <details className={line.key === 'net' ? 'pay-net' : undefined}>
              <summary title={how.how}>
                <span>{t[line.key]}</span>
                <bdi>{money(line.result)}</bdi>
              </summary>
              <div className="pay-how">
                {line.irg && rules ? (
                  <IrgDetail
                    detail={line.irg}
                    rules={rules.irg}
                    locale={locale}
                  />
                ) : line.formula.length ? (
                  <Formula line={line} locale={locale} />
                ) : (
                  <p>{how.entered}</p>
                )}
                <Sources sources={line.sources} locale={locale} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
