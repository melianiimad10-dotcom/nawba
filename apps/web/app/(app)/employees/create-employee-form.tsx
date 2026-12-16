'use client';

import { useState } from 'react';
import type { BranchListItem } from '@nawba/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { FormFeedback } from '@/components/ui/form-feedback';
import { useJsonForm } from '@/lib/use-json-form';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import {
  CreateEmployeeFields,
  type CreateEmployeeDraft,
} from './create-employee-fields';

/** Draft state for onboarding a new employee. */
function useCreateEmployeeDraft(branches: BranchListItem[]) {
  const [form, setForm] = useState<CreateEmployeeDraft>({
    fullName: '',
    employeeNumber: '',
    branchId: branches[0]?.id ?? '',
    email: '',
    phone: '',
    jobTitle: '',
    employmentType: 'full_time',
    startDate: new Date().toLocaleDateString('en-CA'),
  });

  function update(field: keyof CreateEmployeeDraft, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetFields() {
    setForm((current) => ({
      ...current,
      fullName: '',
      employeeNumber: '',
      email: '',
      phone: '',
      jobTitle: '',
    }));
  }

  return { form, update, resetFields };
}

/** Submit state and API handler for employee onboarding. */
function useCreateEmployeeSubmit(
  draft: ReturnType<typeof useCreateEmployeeDraft>,
  messages: Messages,
  onSaved?: () => void,
) {
  const t = messages.employees;
  return useJsonForm({
    path: '/api/employees',
    method: 'POST',
    payload: () => ({
      fullName: draft.form.fullName.trim(),
      employeeNumber: draft.form.employeeNumber.trim(),
      branchId: draft.form.branchId,
      email: draft.form.email.trim() || undefined,
      phone: draft.form.phone.trim() || undefined,
      jobTitle: draft.form.jobTitle.trim() || undefined,
      employmentType: draft.form.employmentType,
      startDate: draft.form.startDate,
    }),
    failure: t.errorCreate,
    network: t.connection,
    confirmation: t.created,
    reset: draft.resetFields,
    onSaved,
  });
}

/** Form component for onboarding a new employee into a branch. */
export function CreateEmployeeForm({
  branches,
  onSaved,
}: {
  branches: BranchListItem[];
  onSaved?: () => void;
}) {
  const { messages } = useI18n();
  const t = messages.employees;
  const draft = useCreateEmployeeDraft(branches);
  const submit = useCreateEmployeeSubmit(draft, messages, onSaved);

  if (branches.length === 0) {
    return <EmptyState title={t.noBranches} hint={t.noBranchesHint} />;
  }

  return (
    <form className="form form-grid" onSubmit={submit.onSubmit}>
      <CreateEmployeeFields
        form={draft.form}
        branches={branches}
        pending={submit.pending}
        onUpdate={draft.update}
        t={t}
      />
      <div className="form-actions">
        <button
          className="button button-primary"
          type="submit"
          disabled={submit.pending}
        >
          {submit.pending ? t.saving : t.addButton}
        </button>
      </div>
      <FormFeedback error={submit.error} success={submit.success} />
    </form>
  );
}
