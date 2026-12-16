'use client';

import { useState } from 'react';
import { ActionDrawer } from '@/components/ui/action-drawer';
import { Field } from '@/components/ui/field';
import { DrawerForm } from '@/components/ui/submit-actions';
import { useJsonForm } from '@/lib/use-json-form';
import type { Messages } from '@/lib/i18n/types';
import { useI18n } from '@/lib/i18n/client';

type OvertimeDraft = { date: string; minutes: string; reason: string };

function OvertimeFormFields({
  form,
  pending,
  onUpdate,
  t,
}: {
  form: OvertimeDraft;
  pending: boolean;
  onUpdate: (field: keyof OvertimeDraft, value: string) => void;
  t: Messages['me'];
}) {
  return (
    <>
      <Field id="overtime-date" label={t.overtimeDate}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={form.date}
            onChange={(e) => onUpdate('date', e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="overtime-minutes" label={t.overtimeMinutes}>
        {(props) => (
          <input
            {...props}
            type="number"
            min={15}
            max={1440}
            value={form.minutes}
            onChange={(e) => onUpdate('minutes', e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="overtime-reason" label={t.reason}>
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

/** Draft state for an overtime request. */
function useOvertimeDraft() {
  const [form, setForm] = useState<OvertimeDraft>({
    date: new Date().toISOString().slice(0, 10),
    minutes: '60',
    reason: '',
  });

  function update(field: keyof OvertimeDraft, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetReason() {
    setForm((current) => ({ ...current, reason: '' }));
  }

  return { form, update, resetReason };
}

/** Submit state and API handler for an overtime request. */
function useSubmitOvertime(draft: ReturnType<typeof useOvertimeDraft>, messages: Messages) {
  const t = messages.me;
  return useJsonForm({
    path: '/api/overtime',
    method: 'POST',
    payload: () => ({
      date: draft.form.date,
      minutes: Number(draft.form.minutes),
      reason: draft.form.reason.trim(),
    }),
    failure: t.overtimeError,
    network: messages.errors.network,
    confirmation: t.overtimeSubmitted,
    reset: draft.resetReason,
  });
}

/** Drawer button and form for submitting an employee overtime request. */
export function OvertimeRequestForm() {
  const { messages } = useI18n();
  const t = messages.me;
  const draft = useOvertimeDraft();
  const submit = useSubmitOvertime(draft, messages);

  return (
    <ActionDrawer
      trigger={t.submitOvertime}
      title={t.overtimeTitle}
      description={t.overtimeHint}
      closeLabel={messages.common.close}
    >
      <DrawerForm submit={submit} saving={messages.common.saving} label={t.submitOvertime}>
        <OvertimeFormFields
          form={draft.form}
          pending={submit.pending}
          onUpdate={draft.update}
          t={t}
        />
      </DrawerForm>
    </ActionDrawer>
  );
}
