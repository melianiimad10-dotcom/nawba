'use client';

import { useState } from 'react';
import type { LeaveTypeDto } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { ActionDrawer } from '@/components/ui/action-drawer';
import { Field } from '@/components/ui/field';
import { DrawerForm } from '@/components/ui/submit-actions';
import { useJsonForm } from '@/lib/use-json-form';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';

type LeaveDraft = {
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  reason: string;
};

function LeaveFormFields({
  form,
  leaveTypes,
  pending,
  onUpdate,
  t,
}: {
  form: LeaveDraft;
  leaveTypes: LeaveTypeDto[];
  pending: boolean;
  onUpdate: (field: keyof LeaveDraft, value: string) => void;
  t: Messages['me'];
}) {
  return (
    <>
      <Field id="leave-type" label={t.leaveType}>
        {(props) => (
          <select
            {...props}
            value={form.leaveTypeId}
            onChange={(e) => onUpdate('leaveTypeId', e.target.value)}
            required
            disabled={pending}
          >
            {leaveTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field id="leave-start" label={t.startDate}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={form.startDate}
            onChange={(e) => onUpdate('startDate', e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="leave-end" label={t.endDate}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={form.endDate}
            onChange={(e) => onUpdate('endDate', e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="leave-reason" label={t.reason}>
        {(props) => (
          <input
            {...props}
            value={form.reason}
            onChange={(e) => onUpdate('reason', e.target.value)}
            required
            minLength={5}
            maxLength={500}
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}

/** Draft state for a self-service leave request. */
function useLeaveDraft(leaveTypes: LeaveTypeDto[]) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<LeaveDraft>({
    leaveTypeId: leaveTypes[0]?.id ?? '',
    startDate: today,
    endDate: today,
    reason: '',
  });

  function update(field: keyof LeaveDraft, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetReason() {
    setForm((current) => ({ ...current, reason: '' }));
  }

  return { form, update, resetReason };
}

/** Submit state and API handler for a leave request. */
function useSubmitLeave(draft: ReturnType<typeof useLeaveDraft>, messages: Messages) {
  const t = messages.me;
  return useJsonForm({
    path: '/api/leave',
    method: 'POST',
    payload: () => ({
      leaveTypeId: draft.form.leaveTypeId,
      startDate: draft.form.startDate,
      endDate: draft.form.endDate,
      reason: draft.form.reason.trim(),
    }),
    failure: t.leaveError,
    network: messages.errors.network,
    confirmation: t.leaveSubmitted,
    reset: draft.resetReason,
  });
}

/** Drawer button and form for submitting a self-service leave request. */
export function LeaveRequestForm({ leaveTypes }: { leaveTypes: LeaveTypeDto[] }) {
  const { messages } = useI18n();
  const t = messages.me;
  const draft = useLeaveDraft(leaveTypes);
  const submit = useSubmitLeave(draft, messages);

  if (leaveTypes.length === 0) {
    return (
      <Button type="button" variant="secondary" size="sm" disabled>
        {t.requestLeave}
      </Button>
    );
  }

  return (
    <ActionDrawer
      trigger={t.requestLeave}
      title={t.requestLeave}
      description={t.leaveHint}
      closeLabel={messages.common.close}
    >
      <DrawerForm submit={submit} saving={messages.common.saving} label={t.submitLeave}>
        <LeaveFormFields
          form={draft.form}
          leaveTypes={leaveTypes}
          pending={submit.pending}
          onUpdate={draft.update}
          t={t}
        />
      </DrawerForm>
    </ActionDrawer>
  );
}
