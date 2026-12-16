'use client';

import { useState } from 'react';
import type { EmployeeListItem } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { useJsonForm } from '@/lib/use-json-form';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';

/** Submit state and request handler for recording a manual attendance event. */
function useAttendanceEventForm(
  employees: EmployeeListItem[],
  messages: Messages,
) {
  const t = messages.attendance;
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const [type, setType] = useState('check_in');

  const submit = useJsonForm({
    path: '/api/attendance/events',
    method: 'POST',
    payload: () => ({ employeeId, type, source: 'manual' }),
    failure: t.error,
    network: t.connection,
    confirmation: t.success,
  });

  return { ...submit, employeeId, setEmployeeId, type, setType };
}

/** Employee and event-type selectors for the attendance form. */
function AttendanceFields({
  employees,
  employeeId,
  onEmployeeChange,
  type,
  onTypeChange,
  eventTypes,
  pending,
  t,
}: {
  employees: EmployeeListItem[];
  employeeId: string;
  onEmployeeChange: (value: string) => void;
  type: string;
  onTypeChange: (value: string) => void;
  eventTypes: Array<{ value: string; label: string }>;
  pending: boolean;
  t: Messages['attendance'];
}) {
  return (
    <>
      <Field id="attendance-employee" label={t.employee}>
        {(props) => (
          <select
            {...props}
            value={employeeId}
            onChange={(event) => onEmployeeChange(event.target.value)}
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

      <Field id="attendance-type" label={t.eventType}>
        {(props) => (
          <select
            {...props}
            value={type}
            onChange={(event) => onTypeChange(event.target.value)}
            disabled={pending}
          >
            {eventTypes.map((event) => (
              <option key={event.value} value={event.value}>
                {event.label}
              </option>
            ))}
          </select>
        )}
      </Field>
    </>
  );
}

export function AttendanceActions({
  employees,
}: {
  employees: EmployeeListItem[];
}) {
  const { messages } = useI18n();
  const t = messages.attendance;
  const form = useAttendanceEventForm(employees, messages);
  const eventTypes = [
    { value: 'check_in', label: t.checkIn },
    { value: 'check_out', label: t.checkOut },
    { value: 'break_start', label: t.breakStart },
    { value: 'break_end', label: t.breakEnd },
  ];

  if (employees.length === 0) {
    return <EmptyState title={t.noEmployees} hint={t.noEmployeesHint} />;
  }

  return (
    <form
      className="form form-grid attendance-record-form"
      onSubmit={form.onSubmit}
    >
      <AttendanceFields
        employees={employees}
        employeeId={form.employeeId}
        onEmployeeChange={form.setEmployeeId}
        type={form.type}
        onTypeChange={form.setType}
        eventTypes={eventTypes}
        pending={form.pending}
        t={t}
      />

      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          loading={form.pending}
          disabled={form.pending || !form.employeeId}
        >
          {form.pending ? t.submitting : t.submit}
        </Button>
      </div>

      <FormFeedback error={form.error} success={form.success} />
    </form>
  );
}
