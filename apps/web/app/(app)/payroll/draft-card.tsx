'use client';

import type {
  PayrollEmployee,
  PayslipRecord,
  PayslipSnapshot,
} from '@nawba/shared';
import { resolvePayrollRules } from '@nawba/shared/dist/payroll';
import type { PayrollCopy } from './copy';

/** Manager draft-preparation card for one selected employee. */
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
      {employee.paidDays < employee.daysInMonth && (
        <div>
          {t.hired} · <bdi dir="ltr">{employee.startDate}</bdi>
          {'\u3000'}
          {t.paidDays} ·{' '}
          <bdi dir="ltr">
            {employee.paidDays} / {employee.daysInMonth}
          </bdi>
        </div>
      )}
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
          employee={employee}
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

/** Share of the legal duration; only part-time employees can have less. */
function WorkRateField({
  employee,
  value,
  minimum,
  t,
}: {
  employee: PayrollEmployee;
  value?: number;
  minimum: number;
  t: PayrollCopy;
}) {
  if (employee.employmentType === 'full_time')
    return <input type="hidden" name="workRate" value={100} />;
  return (
    <label>
      {t.workRate}
      <input
        type="number"
        name="workRate"
        min={minimum}
        max={100}
        defaultValue={value ?? ''}
        aria-describedby="work-rate-hint"
        required
      />
      <small id="work-rate-hint">{t.workRateHint}</small>
    </label>
  );
}

/** Amounts typed by the manager; the server calculates everything else. */
function PayrollDraftForm({
  employee,
  month,
  current,
  previous,
  pending,
  onSave,
  t,
}: {
  employee: PayrollEmployee;
  month: string;
  current?: PayslipRecord;
  previous?: PayslipSnapshot;
  pending: boolean;
  onSave: (action: string, form: FormData) => void;
  t: PayrollCopy;
}) {
  const { rules } = resolvePayrollRules(month);
  return (
    <form
      className="pay-fields"
      key={`${employee.id}:${current?.revision}`}
      action={(form) => onSave('draft', form)}
    >
      <input type="hidden" name="employeeId" value={employee.id} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="revision" value={current?.revision ?? 0} />
      {(['base', 'bonus', 'absence', 'advance'] as const).map((k) => (
        <label key={k}>
          {t[k]}
          <input
            type="number"
            name={k}
            min={k === 'base' ? rules.minimumWage.monthly / 100 : 0}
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
      <WorkRateField
        employee={employee}
        value={current?.snapshot.workRate ?? previous?.workRate}
        minimum={rules.partTime.minimumPercent}
        t={t}
      />
      <label>
        {t.premium}
        <input
          type="number"
          name="premium"
          min={rules.overtime.minimumPremiumPercent}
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
