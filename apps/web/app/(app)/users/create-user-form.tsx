'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type {
  BranchListItem,
  CreateUserResponse,
  EmployeeListItem,
} from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { interpolate } from '@/lib/i18n/interpolate';
import { useI18n } from '@/lib/i18n/client';
import { MANAGEABLE_ROLES } from '@/lib/user-roles';

export function CreateUserForm({
  branches,
  employees,
}: {
  branches: BranchListItem[];
  employees: EmployeeListItem[];
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.users;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    email: '',
    fullName: '',
    password: '',
    branchId: branches[0]?.id ?? '',
    employeeId: '',
    roleNames: ['employee'] as string[],
  });

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function toggleRole(role: string) {
    setForm((current) => ({
      ...current,
      roleNames: current.roleNames.includes(role)
        ? current.roleNames.filter((name) => name !== role)
        : [...current.roleNames, role],
    }));
  }

  function selectEmployee(employeeId: string) {
    const employee = employees.find((item) => item.id === employeeId);
    setForm((current) => ({
      ...current,
      employeeId,
      branchId: employee?.branch.id ?? current.branchId,
    }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.roleNames.length === 0) {
      setError(messages.errors.validation);
      return;
    }

    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email.trim(),
          fullName: form.fullName.trim(),
          password: form.password.trim() || undefined,
          branchId: form.branchId || undefined,
          employeeId: form.employeeId || undefined,
          roleNames: form.roleNames,
        }),
      });

      if (!response.ok) {
        setError(
          response.status === 409
            ? t.emailTaken
            : response.status === 401
              ? messages.errors.unauthorized
              : response.status === 403
                ? messages.errors.forbidden
                : response.status === 400
                  ? messages.errors.validation
                  : t.errorCreate,
        );
        return;
      }

      const result = (await response.json()) as CreateUserResponse;
      setSuccess(
        result.temporaryPassword
          ? interpolate(t.temporaryPassword, {
              password: result.temporaryPassword,
            })
          : t.created,
      );
      setForm({
        email: '',
        fullName: '',
        password: '',
        branchId: branches[0]?.id ?? '',
        employeeId: '',
        roleNames: ['employee'],
      });
      router.refresh();
    } catch {
      setError(t.connection);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form form-grid" onSubmit={onSubmit}>
      <label className="field">
        <span>{t.fullName}</span>
        <input
          value={form.fullName}
          onChange={(event) => update('fullName', event.target.value)}
          required
          minLength={2}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.email}</span>
        <input
          dir="ltr"
          type="email"
          value={form.email}
          onChange={(event) => update('email', event.target.value)}
          required
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.password}</span>
        <input
          dir="ltr"
          type="password"
          value={form.password}
          onChange={(event) => update('password', event.target.value)}
          minLength={12}
          placeholder={t.passwordHint}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.branch}</span>
        <select
          value={form.branchId}
          onChange={(event) => update('branchId', event.target.value)}
          disabled={pending}
        >
          <option value="">{messages.common.notAvailable}</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t.employee}</span>
        <select
          value={form.employeeId}
          onChange={(event) => selectEmployee(event.target.value)}
          disabled={pending}
        >
          <option value="">{t.unlinked}</option>
          {employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.fullName} ({employee.employeeNumber})
            </option>
          ))}
        </select>
      </label>
      <div className="field">
        <span>{t.roles}</span>
        <div className="role-grid">
          {MANAGEABLE_ROLES.map((role) => (
            <label key={role}>
              <input
                type="checkbox"
                checked={form.roleNames.includes(role)}
                onChange={() => toggleRole(role)}
                disabled={pending}
              />
              {messages.roles[role]}
            </label>
          ))}
        </div>
      </div>

      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          loading={pending}
          disabled={pending}
        >
          {pending ? t.creating : t.createButton}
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
