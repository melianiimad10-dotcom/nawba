'use client';

import { useState } from 'react';
import type { EmployeeListItem, ShiftDto } from '@nawba/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { SubmitActions } from '@/components/ui/submit-actions';
import { useJsonForm } from '@/lib/use-json-form';
import type { Messages } from '@/lib/i18n/types';
import { useI18n } from '@/lib/i18n/client';

type ShiftAssignmentFieldsProps = {
  employees: EmployeeListItem[];
  shifts: ShiftDto[];
  employeeId: string;
  setEmployeeId: (v: string) => void;
  shiftId: string;
  setShiftId: (v: string) => void;
  effectiveFrom: string;
  setEffectiveFrom: (v: string) => void;
  effectiveTo: string;
  setEffectiveTo: (v: string) => void;
  pending: boolean;
  t: Messages['shifts'];
};

/** Employee and shift selectors for an assignment. */
function ShiftAssignmentCoreFields({
  employees,
  shifts,
  employeeId,
  setEmployeeId,
  shiftId,
  setShiftId,
  pending,
  t,
}: Pick<
  ShiftAssignmentFieldsProps,
  | 'employees'
  | 'shifts'
  | 'employeeId'
  | 'setEmployeeId'
  | 'shiftId'
  | 'setShiftId'
  | 'pending'
  | 't'
>) {
  return (
    <>
      <Field id="assignment-employee" label={t.employee}>
        {(props) => (
          <select
            {...props}
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            disabled={pending}
          >
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName} — {employee.employeeNumber}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field id="assignment-shift" label={t.shift}>
        {(props) => (
          <select
            {...props}
            value={shiftId}
            onChange={(e) => setShiftId(e.target.value)}
            disabled={pending}
          >
            {shifts.map((shift) => (
              <option key={shift.id} value={shift.id}>
                {shift.name} — {shift.branchName}
              </option>
            ))}
          </select>
        )}
      </Field>
    </>
  );
}

/** Effective date range inputs for an assignment. */
function ShiftAssignmentDateFields({
  effectiveFrom,
  setEffectiveFrom,
  effectiveTo,
  setEffectiveTo,
  pending,
  t,
}: Pick<
  ShiftAssignmentFieldsProps,
  'effectiveFrom' | 'setEffectiveFrom' | 'effectiveTo' | 'setEffectiveTo' | 'pending' | 't'
>) {
  return (
    <>
      <Field id="assignment-from" label={t.effectiveFrom}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="assignment-to" label={t.effectiveTo}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={effectiveTo}
            onChange={(e) => setEffectiveTo(e.target.value)}
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}

function ShiftAssignmentFields(props: ShiftAssignmentFieldsProps) {
  return (
    <>
      <ShiftAssignmentCoreFields {...props} />
      <ShiftAssignmentDateFields {...props} />
    </>
  );
}

/** Draft state for a shift assignment. */
function useShiftAssignmentDraft(employees: EmployeeListItem[], shifts: ShiftDto[]) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const [shiftId, setShiftId] = useState(shifts[0]?.id ?? '');
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState('');

  return {
    employeeId,
    setEmployeeId,
    shiftId,
    setShiftId,
    effectiveFrom,
    setEffectiveFrom,
    effectiveTo,
    setEffectiveTo,
  };
}

/** Submit state and API handler for a shift assignment. */
function useSubmitAssignment(
  draft: ReturnType<typeof useShiftAssignmentDraft>,
  messages: Messages,
) {
  const t = messages.shifts;
  return useJsonForm({
    path: '/api/shifts/assignments',
    method: 'POST',
    payload: () => ({
      employeeId: draft.employeeId,
      shiftId: draft.shiftId,
      effectiveFrom: draft.effectiveFrom,
      ...(draft.effectiveTo ? { effectiveTo: draft.effectiveTo } : {}),
    }),
    failure: t.assignError,
    network: t.assignError,
    confirmation: t.assigned,
  });
}

/** Form for assigning an active employee to a branch shift over a date range. */
export function ShiftAssignmentForm({
  employees,
  shifts,
}: {
  employees: EmployeeListItem[];
  shifts: ShiftDto[];
}) {
  const { messages } = useI18n();
  const t = messages.shifts;
  const draft = useShiftAssignmentDraft(employees, shifts);
  const submit = useSubmitAssignment(draft, messages);

  if (employees.length === 0) {
    return <EmptyState title={t.noEmployees} hint={t.noEmployeesHint} />;
  }
  if (shifts.length === 0) {
    return <EmptyState title={t.noShifts} hint={t.noShiftsHint} />;
  }

  return (
    <form className="form form-grid" onSubmit={submit.onSubmit}>
      <ShiftAssignmentFields
        employees={employees}
        shifts={shifts}
        employeeId={draft.employeeId}
        setEmployeeId={draft.setEmployeeId}
        shiftId={draft.shiftId}
        setShiftId={draft.setShiftId}
        effectiveFrom={draft.effectiveFrom}
        setEffectiveFrom={draft.setEffectiveFrom}
        effectiveTo={draft.effectiveTo}
        setEffectiveTo={draft.setEffectiveTo}
        pending={submit.pending}
        t={t}
      />
      <SubmitActions
        size="md"
        submit={submit}
        saving={t.assigning}
        label={t.assign}
        disabled={!draft.employeeId || !draft.shiftId}
      />
    </form>
  );
}
