'use client';

import type { PayslipRecord, PayslipSnapshot } from '@nawba/shared';
import { completeSnapshot } from '@nawba/shared/dist/payroll';
import type { Locale } from '@/lib/i18n/locales';
import type { PayrollCopy } from './copy';
import { PayslipLines } from './payslip-lines';
import { RevisionHistory } from './revision-history';
import { VerifyPayslip } from './verify-payslip';

const DIFF_KEYS = [
  'base',
  'workRate',
  'proratedBase',
  'bonus',
  'absence',
  'overtime',
  'advance',
  'cnas',
  'irg',
  'net',
] as const;

/** Exports approved unpaid payslips for the month as a semicolon CSV download. */
export function downloadPayrollCsv(
  unpaid: PayslipRecord[],
  month: string,
  t: PayrollCopy,
) {
  const quote = (value: string) =>
    `"${/^[\s=+@-]/.test(value) ? "'" : ''}${value.replaceAll('"', '""')}"`;
  const rows = [
    [t.employee, t.month, `${t.net} (DZD)`],
    ...unpaid.map((row) => [
      `${row.snapshot.number} · ${row.snapshot.name}`,
      month,
      (row.snapshot.net / 100).toFixed(2),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(
      [`\uFEFF${rows.map((row) => row.map(quote).join(';')).join('\r\n')}`],
      { type: 'text/csv;charset=utf-8' },
    ),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `payroll-${month}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Collapsible comparison with the previous payslip amounts. */
function PayslipPreviousDiff({
  current,
  last,
  money,
  t,
}: {
  current: PayslipSnapshot;
  last: PayslipSnapshot;
  money: (cents: number) => string;
  t: PayrollCopy;
}) {
  const before = completeSnapshot(last);
  const after = completeSnapshot(current);
  const show = (key: (typeof DIFF_KEYS)[number], value: number) =>
    key === 'workRate' ? value : money(value);
  return (
    <details>
      <summary>
        {t.previous} · {money(last.net)}
      </summary>
      <dl>
        {DIFF_KEYS.filter((key) => after[key] !== before[key]).map((key) => (
          <div key={key}>
            <dt>{t[key]}</dt>
            <dd>
              <bdi>{show(key, before[key])}</bdi>{' '}
              <span className="pay-arrow">→</span>{' '}
              <bdi>{show(key, after[key])}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** Approval or payment form for a non-draft payslip. */
function PayslipPaymentForm({
  row,
  pending,
  onSave,
  t,
}: {
  row: PayslipRecord;
  pending: boolean;
  onSave: (action: string, form: FormData) => void;
  t: PayrollCopy;
}) {
  return (
    <form
      action={(form) =>
        onSave(row.status === 'draft' ? 'approve' : 'pay', form)
      }
    >
      <input type="hidden" name="id" value={row.id} />
      <input type="hidden" name="revision" value={row.revision} />
      {row.status === 'approved' && (
        <label>
          {t.reference}
          <input name="reference" required maxLength={120} />
        </label>
      )}
      <button disabled={pending}>
        {row.status === 'draft' ? t.approve : t.pay}
      </button>
    </form>
  );
}

/** Renders an individual payslip breakdown with print and approval/payment controls. */
export function PayslipCard({
  row,
  last,
  month,
  manage,
  approve,
  pending,
  onSave,
  onPrint,
  money,
  locale,
  t,
}: {
  row: PayslipRecord;
  last?: PayslipSnapshot;
  month: string;
  manage: boolean;
  approve: boolean;
  pending: boolean;
  onSave: (action: string, form: FormData) => void;
  onPrint: (row: PayslipRecord) => void;
  money: (cents: number) => string;
  locale: Locale;
  t: PayrollCopy;
}) {
  const s = row.snapshot;
  return (
    <section className="ui-panel pay-card">
      <div className="pay-sheet" id={`print-${row.id}`}>
        <div>
          {s.employer} · {month} · {t[row.status]}
        </div>
        <h2>
          {s.name} · {s.number}
        </h2>
        <div>
          {t.minutes} · {s.minutes}
          {'\u3000'}
          {t.premium} · {s.premium}
        </div>
        <PayslipLines snapshot={s} locale={locale} />
        {manage && (
          <dl>
            <div>
              <dt>{t.cost}</dt>
              <dd>{money(s.gross + s.employerContribution + s.socialWorks)}</dd>
            </div>
          </dl>
        )}
        {row.reference && (
          <p>
            {t.reference} · {row.reference}
          </p>
        )}
      </div>
      <VerifyPayslip
        key={`verify-${row.revision}`}
        snapshot={s}
        locale={locale}
      />
      {manage && (
        <RevisionHistory
          key={`history-${row.revision}`}
          id={row.id}
          locale={locale}
        />
      )}
      {manage && last && row.status === 'draft' ? (
        <PayslipPreviousDiff current={s} last={last} money={money} t={t} />
      ) : null}
      {row.status !== 'draft' && (
        <button onClick={() => onPrint(row)}>{t.print}</button>
      )}
      {(approve && row.status === 'draft') ||
      (manage && row.status === 'approved') ? (
        <PayslipPaymentForm row={row} pending={pending} onSave={onSave} t={t} />
      ) : null}
    </section>
  );
}
