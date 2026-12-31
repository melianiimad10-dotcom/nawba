'use client';

import { useState } from 'react';
import type {
  PayslipSnapshot,
  Verification,
  VerifiedLine,
} from '@nawba/shared';
import { verifySnapshot } from '@nawba/shared/dist/payroll';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/i18n/locales';
import { payrollCopy } from './copy';
import { explainCopy } from './explain-copy';
import { payrollMoney, payrollNumber } from './format';
import './payslip-lines.css';

/** Names a line and shows both amounts so the difference can be discussed. */
function Mismatch({ line, locale }: { line: VerifiedLine; locale: Locale }) {
  const t = explainCopy[locale].verify;
  const isDays = line.key === 'paidDays' || line.key === 'daysInMonth';
  const format = isDays ? payrollNumber(locale) : payrollMoney(locale);
  const label =
    line.key === 'paidDays' || line.key === 'daysInMonth'
      ? t[line.key]
      : payrollCopy[locale][line.key];
  return (
    <li>
      ✗ {label} · {t.stored} <bdi>{format(line.stored)}</bdi> · {t.computed}{' '}
      <bdi>{format(line.computed)}</bdi>
    </li>
  );
}

function Result({ result, locale }: { result: Verification; locale: Locale }) {
  const t = explainCopy[locale].verify;
  const ok = result.status === 'match';
  return (
    <>
      <p className={ok ? 'alert alert-success' : 'alert alert-danger'}>
        <strong>
          {ok ? '✓' : '✗'} {t[result.status]}
        </strong>
      </p>
      <ul>
        {result.lines
          .filter((line) => !line.ok)
          .map((line) => (
            <Mismatch key={line.key} line={line} locale={locale} />
          ))}
      </ul>
      {result.status !== 'unverifiable' && <small>{t.limit}</small>}
    </>
  );
}

/** Recalculates a payslip in the browser, without any request to the server. */
export function VerifyPayslip({
  snapshot,
  locale,
}: {
  snapshot: PayslipSnapshot;
  locale: Locale;
}) {
  const [result, setResult] = useState<Verification>();
  return (
    <div className="pay-verify">
      <Button size="sm" onClick={() => setResult(verifySnapshot(snapshot))}>
        {explainCopy[locale].verify.run}
      </Button>
      <div role="status">
        {result && <Result result={result} locale={locale} />}
      </div>
    </div>
  );
}
