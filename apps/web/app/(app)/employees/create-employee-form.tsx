'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem } from '@workforce/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { useI18n } from '@/lib/i18n/client';

const employmentTypes = [
  'full_time',
  'part_time',
  'contract',
  'intern',
] as const;

export function CreateEmployeeForm({
  branches,
  onSaved,
}: {
  branches: BranchListItem[];
  onSaved?: () => void;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.employees;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    employeeNumber: '',
    branchId: branches[0]?.id ?? '',
    email: '',
    phone: '',
    jobTitle: '',
    employmentType: 'full_time',
    startDate: new Date().toLocaleDateString('en-CA'),
  });

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          employeeNumber: form.employeeNumber.trim(),
          branchId: form.branchId,
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
          jobTitle: form.jobTitle.trim() || undefined,
          employmentType: form.employmentType,
          startDate: form.startDate,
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
                : t.errorCreate,
        );
        return;
      }

      setSuccess(t.created);
      setForm((current) => ({
        ...current,
        fullName: '',
        employeeNumber: '',
        email: '',
        phone: '',
        jobTitle: '',
      }));
      router.refresh();
      onSaved?.();
    } catch {
      setError(t.connection);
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
      <label className="field">
        <span>{t.fields.fullName}</span>
        <input
          value={form.fullName}
          onChange={(event) => update('fullName', event.target.value)}
          required
          minLength={2}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.employeeNumber}</span>
        <input
          dir="ltr"
          value={form.employeeNumber}
          onChange={(event) =>
            update('employeeNumber', event.target.value)
          }
          required
          disabled={pending}
          placeholder={t.employeeNumberPlaceholder}
        />
      </label>
      <label className="field">
        <span>{t.fields.branch}</span>
        <select
          value={form.branchId}
          onChange={(event) => update('branchId', event.target.value)}
          required
          disabled={pending}
        >
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t.fields.jobTitle}</span>
        <input
          value={form.jobTitle}
          onChange={(event) => update('jobTitle', event.target.value)}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.email}</span>
        <input
          dir="ltr"
          type="email"
          value={form.email}
          onChange={(event) => update('email', event.target.value)}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.phone}</span>
        <input
          dir="ltr"
          value={form.phone}
          onChange={(event) => update('phone', event.target.value)}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.employmentType}</span>
        <select
          value={form.employmentType}
          onChange={(event) =>
            update('employmentType', event.target.value)
          }
          disabled={pending}
        >
          {employmentTypes.map((value) => (
            <option key={value} value={value}>
              {t.types[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t.fields.startDate}</span>
        <input
          type="date"
          value={form.startDate}
          onChange={(event) => update('startDate', event.target.value)}
          required
          disabled={pending}
        />
      </label>

      <div className="form-actions">
        <button
          className="button button-primary"
          type="submit"
          disabled={pending}
        >
          {pending ? t.saving : t.addButton}
        </button>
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
