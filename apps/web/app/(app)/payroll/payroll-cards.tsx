'use client';

import type {
  PayrollEmployee,
  PayslipSnapshot,
  PayslipRecord,
} from '@nawba/shared';
import type { PayrollCopy } from './copy';

const SLIP_LINES = [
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

const DIFF_KEYS = [
  'base',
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

/** Manager draft-preparation card for one selected full-time employee. */
export function PayrollDraftCard({
  employees,
  employee,
  selected,
  onSelect,
  current,
  previous,
  month,
  pending,
  onSave,
  money,
  t,
}: {
  employees: PayrollEmployee[];
  employee: PayrollEmployee;
  selected: string;
  onSelect: (id: string) => void;
  current?: PayslipRecord;
  previous?: PayslipSnapshot;
  month: string;
  pending: boolean;
  onSave: (action: string, form: FormData) => void;
  money: (cents: number) => string;
  t: PayrollCopy;
}) {
  return (
    <section className="ui-panel pay-card">
      <h2>{t.prepare}</h2>
      <label>
        {t.employee}
        <select value={selected} onChange={(e) => onSelect(e.target.value)}>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName} · {e.employeeNumber}
            </option>
          ))}
        </select>
      </label>
      <div>
        {t.minutes} ·{' '}
        {employee.overtimeRequests.reduce((sum, r) => sum + r.minutes, 0)}
        {'\u3000'}
        {t.issues} ·{' '}
        {employee.attendanceIssues ?? employee._count.attendanceSessions}
      </div>
      {employee.leaveRequests.map((r, i) => (
        <div key={i}>
          {t.leave} · {r.leaveType.name} · {r.startDate.slice(0, 10)} —{' '}
          {r.endDate.slice(0, 10)}
        </div>
      ))}
      {previous && (
        <p>
          {t.previous} · {money(previous.net)}
        </p>
      )}
      {(!current || current.status === 'draft') && (
        <PayrollDraftForm
          selected={selected}
          month={month}
          current={current}
          previous={previous}
          pending={pending}
          onSave={onSave}
          t={t}
        />
      )}
    </section>
  );
}

function PayrollDraftForm({
  selected,
  month,
  current,
  previous,
  pending,
  onSave,
  t,
}: {
  selected: string;
  month: string;
  current?: PayslipRecord;
  previous?: PayslipSnapshot;
  pending: boolean;
  onSave: (action: string, form: FormData) => void;
  t: PayrollCopy;
}) {
  return (
    <form
      className="pay-fields"
      key={`${selected}:${current?.revision}`}
      action={(form) => onSave('draft', form)}
    >
      <input type="hidden" name="employeeId" value={selected} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="revision" value={current?.revision ?? 0} />
      {(['base', 'bonus', 'absence', 'advance'] as const).map((k) => (
        <label key={k}>
          {t[k]}
          <input
            type="number"
            name={k}
            min={k === 'base' ? 24000 : 0}
            max={10000000}
            step=".01"
            defaultValue={
              current
                ? current.snapshot[k] / 100
                : k === 'base'
                  ? previous
                    ? previous.base / 100
                    : ''
                  : 0
            }
            required
          />
        </label>
      ))}
      <label>
        {t.premium}
        <input
          type="number"
          name="premium"
          min="50"
          max="500"
          defaultValue={current?.snapshot.premium ?? previous?.premium ?? 50}
          required
        />
      </label>
      <label>
        <span>
          <input
            type="checkbox"
            name="relief"
            defaultChecked={current?.snapshot.relief ?? previous?.relief}
          />{' '}
          {t.relief}
        </span>
      </label>
      <button disabled={pending}>{t.save}</button>
    </form>
  );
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
  return (
    <details>
      <summary>
        {t.previous} · {money(last.net)}
      </summary>
      <dl>
        {DIFF_KEYS.filter((key) => current[key] !== last[key]).map((key) => (
          <div key={key}>
            <dt>{t[key]}</dt>
            <dd>
              {money(last[key])} → {money(current[key])}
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
      action={(form) => onSave(row.status === 'draft' ? 'approve' : 'pay', form)}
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
  t: PayrollCopy;
}) {
  const s = row.snapshot;
  return (
    <section className="ui-panel pay-card">
      <div className="pay-sheet" id={`print-${row.id}`}>
        <div>
          {s.employer} · {month} · {t[row.status]}
        </div>
        <h2>{s.name} · {s.number}</h2>
        <div>
          {t.minutes} · {s.minutes}
          {'\u3000'}
          {t.premium} · {s.premium}
        </div>
        <dl>
          {SLIP_LINES.map((k) => (
            <div key={k}>
              <dt>{t[k]}</dt>
              <dd>{money(s[k])}</dd>
            </div>
          ))}
          {manage && (
            <div>
              <dt>{t.cost}</dt>
              <dd>{money(s.gross + s.employerContribution + s.socialWorks)}</dd>
            </div>
          )}
        </dl>
        {row.reference && (
          <p>
            {t.reference} · {row.reference}
          </p>
        )}
      </div>
      {manage && last && row.status === 'draft' ? (
        <PayslipPreviousDiff
          current={s}
          last={last}
          money={money}
          t={t}
        />
      ) : null}
      {row.status !== 'draft' && (
        <button onClick={() => onPrint(row)}>{t.print}</button>
      )}
      {((approve && row.status === 'draft') ||
        (manage && row.status === 'approved')) ? (
        <PayslipPaymentForm
          row={row}
          pending={pending}
          onSave={onSave}
          t={t}
        />
      ) : null}
    </section>
  );
}
