'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type {
  EmployeeListItem,
  ShiftDto,
} from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

export function ShiftAssignmentForm({
  employees,
  shifts,
}: {
  employees: EmployeeListItem[];
  shifts: ShiftDto[];
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.shifts;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [employeeId, setEmployeeId] = useState(
    employees[0]?.id ?? '',
  );
  const [shiftId, setShiftId] = useState(shifts[0]?.id ?? '');
  const [effectiveFrom, setEffectiveFrom] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [effectiveTo, setEffectiveTo] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/shifts/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId,
          shiftId,
          effectiveFrom,
          ...(effectiveTo ? { effectiveTo } : {}),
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
                : t.assignError,
        );
        return;
      }

      setSuccess(t.assigned);
      router.refresh();
    } catch {
      setError(t.assignError);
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

  if (shifts.length === 0) {
    return (
      <EmptyState title={t.noShifts} hint={t.noShiftsHint} />
    );
  }

  return (
    <form className="form form-grid" onSubmit={onSubmit}>
      <Field id="assignment-employee" label={t.employee}>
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

      <Field id="assignment-shift" label={t.shift}>
        {(props) => (
          <select
            {...props}
            value={shiftId}
            onChange={(event) =>
              setShiftId(event.target.value)
            }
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

      <Field id="assignment-from" label={t.effectiveFrom}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={effectiveFrom}
            onChange={(event) =>
              setEffectiveFrom(event.target.value)
            }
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
            onChange={(event) =>
              setEffectiveTo(event.target.value)
            }
            disabled={pending}
          />
        )}
      </Field>

      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          loading={pending}
          disabled={pending || !employeeId || !shiftId}
        >
          {pending ? t.assigning : t.assign}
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
