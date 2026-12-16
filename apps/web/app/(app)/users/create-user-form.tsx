'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem, CreateUserResponse, EmployeeListItem } from '@nawba/shared';
import { SubmitActions } from '@/components/ui/submit-actions';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { interpolate } from '@/lib/i18n/interpolate';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import { CreateUserFields, type CreateUserDraft } from './create-user-fields';

function emptyDraft(branches: BranchListItem[]): CreateUserDraft {
  return {
    email: '',
    fullName: '',
    password: '',
    branchId: branches[0]?.id ?? '',
    employeeId: '',
    roleNames: ['employee'],
  };
}

/** Draft state and field handlers for the account creation form. */
function useCreateUserDraft(branches: BranchListItem[], employees: EmployeeListItem[]) {
  const [form, setForm] = useState<CreateUserDraft>(() => emptyDraft(branches));

  function update(field: keyof CreateUserDraft, value: string) {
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

  const reset = () => setForm(emptyDraft(branches));
  return { form, update, toggleRole, selectEmployee, reset };
}

/** Submit state and API handler for account creation. */
function useCreateUserSubmit(
  getForm: () => CreateUserDraft,
  reset: () => void,
  messages: Messages,
) {
  const router = useRouter();
  const t = messages.users;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = getForm();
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
            : resolveApiErrorMessage(response.status, messages.errors, t.errorCreate),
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
      reset();
      router.refresh();
    } catch {
      setError(t.connection);
    } finally {
      setPending(false);
    }
  }

  return { pending, error, success, onSubmit };
}

/** Form for provisioning a new user account with roles and optional employee link. */
export function CreateUserForm({
  branches,
  employees,
}: {
  branches: BranchListItem[];
  employees: EmployeeListItem[];
}) {
  const { messages } = useI18n();
  const t = messages.users;
  const draft = useCreateUserDraft(branches, employees);
  const submit = useCreateUserSubmit(() => draft.form, draft.reset, messages);

  return (
    <form className="form form-grid" onSubmit={submit.onSubmit}>
      <CreateUserFields
        form={draft.form}
        branches={branches}
        employees={employees}
        pending={submit.pending}
        onUpdate={draft.update}
        onSelectEmployee={draft.selectEmployee}
        onToggleRole={draft.toggleRole}
        messages={messages}
      />
      <SubmitActions size="md" submit={submit} saving={t.creating} label={t.createButton} />
    </form>
  );
}
