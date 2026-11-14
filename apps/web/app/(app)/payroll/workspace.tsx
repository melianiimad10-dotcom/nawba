'use client';
import { useState, useTransition } from 'react';
import type { PayrollMonthView, PayslipRecord } from '@workforce/shared';
import { submitPayroll } from './actions';
import type { PayrollCopy } from './copy';

export function PayrollWorkspace({
  data,
  month,
  manage,
  approve,
  locale,
  t,
}: {
  data: PayrollMonthView;
  month: string;
  manage: boolean;
  approve: boolean;
  locale: string;
  t: PayrollCopy;
}) {
  const [selected, select] = useState(data.employees[0]?.id ?? '');
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  const money = (cents: number) =>
    new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'DZD',
    }).format(cents / 100);
  const employee = data.employees.find((row) => row.id === selected);
  const current = data.slips.find((row) => row.employeeId === selected);
  const previous = data.previous.find(
    (row) => row.employeeId === selected,
  )?.snapshot;
  const unpaid = data.slips.filter((row) => row.status === 'approved');
  const save = (action: string, form: FormData) =>
    start(async () => {
      try {
        setMessage(t[await submitPayroll(action, form)]);
      } catch {
        setMessage(t.error);
      }
    });
  function download() {
    const quote = (value: string) =>
      '"' +
      (/^[\s=+@-]/.test(value) ? "'" : '') +
      value.replaceAll('"', '""') +
      '"';
    const rows = [
      [t.employee, t.month, t.net + ' (DZD)'],
      ...unpaid.map((row) => [
        row.snapshot.number + ' · ' + row.snapshot.name,
        month,
        (row.snapshot.net / 100).toFixed(2),
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ['\uFEFF' + rows.map((row) => row.map(quote).join(';')).join('\r\n')],
        { type: 'text/csv;charset=utf-8' },
      ),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'payroll-' + month + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function print(row: PayslipRecord) {
    const sheet = document.getElementById('print-' + row.id);
    if (!sheet) return;
    sheet.classList.add('printing');
    window.print();
    sheet.classList.remove('printing');
  }
  return (
    <>
      {manage && (
        <section className="ui-panel pay-card">
          <h2>{t.due}</h2>
          <strong>
            {money(unpaid.reduce((sum, row) => sum + row.snapshot.net, 0))}
          </strong>
          <button disabled={!unpaid.length} onClick={download}>
            {t.list}
          </button>
        </section>
      )}
      {manage && employee && (
        <section className="ui-panel pay-card">
          <h2>{t.prepare}</h2>
          <label>
            {t.employee}
            <select
              value={selected}
              onChange={(e) => {
                select(e.target.value);
                setMessage('');
              }}
            >
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} · {e.employeeNumber}
                </option>
              ))}
            </select>
          </label>
          <div>
            {t.minutes} ·{' '}
            {employee.overtimeRequests.reduce((sum, r) => sum + r.minutes, 0)}　
            {t.issues} · {employee._count.attendanceSessions}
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
            <form
              className="pay-fields"
              key={selected + ':' + current?.revision}
              action={(form) => save('draft', form)}
            >
              <input type="hidden" name="employeeId" value={selected} />
              <input type="hidden" name="month" value={month} />
              <input
                type="hidden"
                name="revision"
                value={current?.revision ?? 0}
              />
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
                  defaultValue={
                    current?.snapshot.premium ?? previous?.premium ?? 50
                  }
                  required
                />
              </label>
              <label>
                <span>
                  <input
                    type="checkbox"
                    name="relief"
                    defaultChecked={
                      current?.snapshot.relief ?? previous?.relief
                    }
                  />{' '}
                  {t.relief}
                </span>
              </label>
              <button disabled={pending}>{t.save}</button>
            </form>
          )}
        </section>
      )}
      <p role="status">{message}</p>
      <h2>{t.payslips}</h2>
      {!data.slips.length && <p>{t.empty}</p>}
      {data.slips.map((row) => {
        const s = row.snapshot;
        const last = data.previous.find(
          (entry) => entry.employeeId === row.employeeId,
        )?.snapshot;
        return (
          <section key={row.id} className="ui-panel pay-card">
            <div className="pay-sheet" id={'print-' + row.id}>
              <div>
                {s.employer} · {month} · {t[row.status]}
              </div>
              <h2>
                {s.name} · {s.number}
              </h2>
              <div>
                {t.minutes} · {s.minutes}　{t.premium} · {s.premium}
              </div>
              <dl>
                {(
                  [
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
                  ] as const
                ).map((k) => (
                  <div key={k}>
                    <dt>{t[k]}</dt>
                    <dd>{money(s[k])}</dd>
                  </div>
                ))}
                {manage && (
                  <div>
                    <dt>{t.cost}</dt>
                    <dd>
                      {money(s.gross + s.employerContribution + s.socialWorks)}
                    </dd>
                  </div>
                )}
              </dl>
              {row.reference && (
                <p>
                  {t.reference} · {row.reference}
                </p>
              )}
            </div>
            {manage && last && row.status === 'draft' && (
              <details>
                <summary>
                  {t.previous} · {money(last.net)}
                </summary>
                <dl>
                  {(
                    [
                      'base',
                      'bonus',
                      'absence',
                      'overtime',
                      'advance',
                      'cnas',
                      'irg',
                      'net',
                    ] as const
                  )
                    .filter((key) => s[key] !== last[key])
                    .map((key) => (
                      <div key={key}>
                        <dt>{t[key]}</dt>
                        <dd>
                          {money(last[key])} → {money(s[key])}
                        </dd>
                      </div>
                    ))}
                </dl>
              </details>
            )}
            {row.status !== 'draft' && (
              <button onClick={() => print(row)}>{t.print}</button>
            )}
            {((approve && row.status === 'draft') ||
              (manage && row.status === 'approved')) && (
              <form
                action={(f) =>
                  save(row.status === 'draft' ? 'approve' : 'pay', f)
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
            )}
          </section>
        );
      })}
    </>
  );
}
