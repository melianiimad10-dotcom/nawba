'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { EmployeeListItem } from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

export function AttendanceActions({
  employees,
}: {
  employees: EmployeeListItem[];
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.attendance;
  const eventTypes = [
    { value: 'check_in', label: t.checkIn },
    { value: 'check_out', label: t.checkOut },
    { value: 'break_start', label: t.breakStart },
    { value: 'break_end', label: t.breakEnd },
  ];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [employeeId, setEmployeeId] = useState(
    employees[0]?.id ?? '',
  );
  const [type, setType] = useState('check_in');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/attendance/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId,
          type,
          source: 'manual',
        }),
      });

      if (!response.ok) {
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.error,
        );
        return;
      }

      setSuccess(t.success);
      router.refresh();
    } catch {
      setError(t.connection);
    } finally {
      setPending(false);
    }
  }

  if (employees.length === 0) {
    return (
      <EmptyState
        title={t.noEmployees}
        hint={t.noEmployeesHint}
      />
    );
  }

  return (
    <form
      className="form form-grid attendance-record-form"
      onSubmit={onSubmit}
    >
      <Field id="attendance-employee" label={t.employee}>
        {(props) => (
          <select
            {...props}
            value={employeeId}
            onChange={(event) =>
              setEmployeeId(event.target.value)
            }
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
            onChange={(event) => setType(event.target.value)}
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

      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          loading={pending}
          disabled={pending || !employeeId}
        >
          {pending ? t.submitting : t.submit}
        </Button>
      </div>

      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="alert alert-success" role="status">
          {success}
        </p>
      ) : null}
    </form>
  );
}
