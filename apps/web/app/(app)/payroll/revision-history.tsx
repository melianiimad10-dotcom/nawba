'use client';

import { useState } from 'react';
import type { PayrollChange, PayrollRevisionView } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { loadPayrollHistory } from './actions';
import { payrollCopy } from './copy';
import { explainCopy } from './explain-copy';
import { payrollMoney } from './format';

const UNITLESS = new Set(['workRate', 'premium', 'minutes']);

function changeValue(
  key: string,
  value: PayrollChange['before'],
  locale: Locale,
) {
  const t = explainCopy[locale].history;
  if (value === null) return t.none;
  if (typeof value === 'boolean') return value ? t.yes : t.no;
  if (typeof value === 'number')
    return UNITLESS.has(key) ? String(value) : payrollMoney(locale)(value);
  if (key === 'status')
    return t.status[value as PayrollRevisionView['status']] ?? value;
  if (value === 'full_time') return payrollCopy[locale].fullTime;
  if (value === 'part_time') return payrollCopy[locale].partTime;
  return value;
}

function Version({
  row,
  locale,
}: {
  row: PayrollRevisionView;
  locale: Locale;
}) {
  const t = explainCopy[locale].history;
  const labels: Record<string, string> = {
    ...payrollCopy[locale],
    ...t.fields,
  };
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Algiers',
  });
  return (
    <li>
      <strong>
        <bdi>{row.revision}</bdi> · {t.status[row.status]}
      </strong>
      <div>
        <bdi>{row.actorName ?? t.unknownActor}</bdi> ·{' '}
        <time dateTime={row.createdAt}>
          {date.format(new Date(row.createdAt))}
        </time>
      </div>
      {!row.changes.length && <div>{t.first}</div>}
      {row.changes.map(({ key, before, after }) => (
        <div key={key}>
          {labels[key] ?? key} · <bdi>{changeValue(key, before, locale)}</bdi>{' '}
          <span className="pay-arrow">→</span>{' '}
          <bdi>{changeValue(key, after, locale)}</bdi>
        </div>
      ))}
    </li>
  );
}

/** Every stored version of a payslip, loaded the first time it is opened. */
export function RevisionHistory({
  id,
  locale,
}: {
  id: string;
  locale: Locale;
}) {
  const t = explainCopy[locale].history;
  const [rows, setRows] = useState<PayrollRevisionView[] | null>();
  const load = async (open: boolean) => {
    if (!open || rows) return;
    setRows(undefined);
    try {
      setRows(await loadPayrollHistory(id));
    } catch {
      setRows(null);
    }
  };
  return (
    <details onToggle={(event) => void load(event.currentTarget.open)}>
      <summary>{t.title}</summary>
      {rows === undefined && <p role="status">{t.loading}</p>}
      {rows === null && <p role="alert">{t.error}</p>}
      {rows && (
        <ol className="pay-versions">
          {rows.map((row) => (
            <Version key={row.revision} row={row} locale={locale} />
          ))}
        </ol>
      )}
    </details>
  );
}
