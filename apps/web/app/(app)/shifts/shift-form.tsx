'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem } from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function ShiftForm({
  branches,
}: {
  branches: BranchListItem[];
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.shifts;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [branchId, setBranchId] = useState(
    branches[0]?.id ?? '',
  );
  const [name, setName] = useState('');
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [graceMinutes, setGraceMinutes] = useState(10);
  const [workingDays, setWorkingDays] = useState<number[]>([
    1, 2, 3, 4, 5,
  ]);
  const [overtimeEligible, setOvertimeEligible] = useState(true);
  const [effectiveFrom, setEffectiveFrom] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [effectiveTo, setEffectiveTo] = useState('');

  function toggleDay(day: number) {
    setWorkingDays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId,
          name,
          startMinute: toMinutes(start),
          endMinute: toMinutes(end),
          breakMinutes,
          graceMinutes,
          workingDays,
          overtimeEligible,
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
                : t.createError,
        );
        return;
      }

      setSuccess(t.created);
      setName('');
      router.refresh();
    } catch {
      setError(t.createError);
    } finally {
      setPending(false);
    }
  }

  if (branches.length === 0) {
    return (
      <EmptyState
        title={t.noBranches}
        hint={t.noBranchesHint}
      />
    );
  }

  return (
    <form className="form form-grid" onSubmit={onSubmit}>
      <Field id="shift-branch" label={t.branch}>
        {(props) => (
          <select
            {...props}
            value={branchId}
            onChange={(event) =>
              setBranchId(event.target.value)
            }
            disabled={pending}
          >
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field id="shift-name" label={t.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
            disabled={pending}
          />
        )}
      </Field>

      <Field id="shift-start" label={t.startTime}>
        {(props) => (
          <input
            {...props}
            type="time"
            value={start}
            onChange={(event) => setStart(event.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>

      <Field id="shift-end" label={t.endTime}>
        {(props) => (
          <input
            {...props}
            type="time"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>

      <Field id="shift-break" label={t.breakMinutes}>
        {(props) => (
          <input
            {...props}
            type="number"
            min={0}
            max={240}
            value={breakMinutes}
            onChange={(event) =>
              setBreakMinutes(Number(event.target.value))
            }
            disabled={pending}
          />
        )}
      </Field>

      <Field id="shift-grace" label={t.graceMinutes}>
        {(props) => (
          <input
            {...props}
            type="number"
            min={0}
            max={120}
            value={graceMinutes}
            onChange={(event) =>
              setGraceMinutes(Number(event.target.value))
            }
            disabled={pending}
          />
        )}
      </Field>

      <div className="field">
        <span>{t.workingDays}</span>
        <div className="role-grid">
          {t.dayLabels.map((label, index) => {
            const day = index + 1;
            return (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={workingDays.includes(day)}
                  onChange={() => toggleDay(day)}
                  disabled={pending}
                />
                {label}
              </label>
            );
          })}
        </div>
      </div>

      <label className="field">
        <span>{t.overtimeEligible}</span>
        <input
          type="checkbox"
          checked={overtimeEligible}
          onChange={(event) =>
            setOvertimeEligible(event.target.checked)
          }
          disabled={pending}
        />
      </label>

      <Field id="shift-from" label={t.effectiveFrom}>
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

      <Field id="shift-to" label={t.effectiveTo}>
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
          disabled={pending || !branchId || !name}
        >
          {pending ? t.saving : t.save}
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
