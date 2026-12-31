'use client';

import { useState, useTransition } from 'react';
import type { PayrollMonthView, PayslipRecord } from '@nawba/shared';
import { submitPayroll } from './actions';
import type { PayrollCopy } from './copy';
import type { Locale } from '@/lib/i18n/locales';
import { PayrollDraftCard } from './draft-card';
import { payrollMoney } from './format';
import { downloadPayrollCsv, PayslipCard } from './payroll-cards';

/** Selection, message, and server-action state for the payroll workspace. */
function usePayrollState(data: PayrollMonthView, t: PayrollCopy) {
  const [selected, select] = useState(data.employees[0]?.id ?? '');
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();

  const employee = data.employees.find((row) => row.id === selected);
  const current = data.slips.find((row) => row.employeeId === selected);
  const previous = data.previous.find((row) => row.employeeId === selected)?.snapshot;

  const save = (action: string, form: FormData) =>
    start(async () => {
      try {
        setMessage(t[await submitPayroll(action, form)]);
      } catch {
        setMessage(t.error);
      }
    });

  return {
    selected,
    select,
    message,
    setMessage,
    pending,
    employee,
    current,
    previous,
    save,
  };
}

/** Prints one payslip sheet through the browser print dialog. */
function printPayslip(row: PayslipRecord) {
  const sheet = document.getElementById(`print-${row.id}`);
  if (!sheet) return;
  sheet.classList.add('printing');
  window.print();
  sheet.classList.remove('printing');
}

/** Interactive monthly payroll preparation, approval, payment, and export workspace. */
function usePayrollWorkspaceState({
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
  locale: Locale;
  t: PayrollCopy;
}) {
  const money = payrollMoney(locale);
  const state = usePayrollState(data, t);
  const unpaid = data.slips.filter((row) => row.status === 'approved');

  return { data, t, manage, money, unpaid, month, state, approve, locale };
}

export function PayrollWorkspace(props: Parameters<typeof usePayrollWorkspaceState>[0]) {
  const model = usePayrollWorkspaceState(props);
  const { data, t, manage, money, unpaid, month, state, approve, locale } = model;
  return (
    <>
      {!data.rules.confirmed && (
        <p className="pay-warning" role="note">
          {t.rulesUnconfirmed} <bdi dir="ltr">({data.rules.reviewedThrough})</bdi>
        </p>
      )}
      {manage && (
        <section className="ui-panel pay-card">
          <h2>{t.due}</h2>
          <strong>{money(unpaid.reduce((sum, row) => sum + row.snapshot.net, 0))}</strong>
          <button disabled={!unpaid.length} onClick={() => downloadPayrollCsv(unpaid, month, t)}>
            {t.list}
          </button>
        </section>
      )}
      {manage && state.employee && (
        <PayrollDraftCard
          employees={data.employees}
          employee={state.employee}
          selected={state.selected}
          onSelect={(id) => {
            state.select(id);
            state.setMessage('');
          }}
          current={state.current}
          previous={state.previous}
          month={month}
          pending={state.pending}
          onSave={state.save}
          money={money}
          t={t}
        />
      )}
      <p role="status">{state.message}</p>
      <h2>{t.payslips}</h2>
      {!data.slips.length && <p>{t.empty}</p>}
      {data.slips.map((row) => (
        <PayslipCard
          key={row.id}
          row={row}
          last={data.previous.find((entry) => entry.employeeId === row.employeeId)?.snapshot}
          month={month}
          manage={manage}
          approve={approve}
          pending={state.pending}
          onSave={state.save}
          onPrint={printPayslip}
          money={money}
          locale={locale}
          t={t}
        />
      ))}
    </>
  );
}
