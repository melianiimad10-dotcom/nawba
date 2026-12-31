'use client';

import { useState } from 'react';
import type { AttendanceEventType } from '@nawba/shared';
import { ActionDrawer } from '@/components/ui/action-drawer';
import { Field } from '@/components/ui/field';
import { DrawerForm } from '@/components/ui/submit-actions';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import { useJsonForm } from '@/lib/use-json-form';
import { correctionPayload, type CorrectionDraft } from './correction-draft';
import { punchLabels } from './me-panel-helpers';

function CorrectionFields({
  draft,
  today,
  pending,
  onChange,
  t,
}: {
  draft: CorrectionDraft;
  today: string;
  pending: boolean;
  onChange: (change: Partial<CorrectionDraft>) => void;
  t: Messages['me'];
}) {
  return (
    <>
      <Field id="correction-type" label={t.correctionType}>
        {(props) => (
          <select
            {...props}
            value={draft.type}
            onChange={(e) => onChange({ type: e.target.value as AttendanceEventType })}
            disabled={pending}
          >
            {Object.entries(punchLabels(t)).map(([type, label]) => (
              <option key={type} value={type}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field id="correction-date" label={t.date}>
        {(props) => (
          <input
            {...props}
            type="date"
            max={today}
            value={draft.date}
            onChange={(e) => onChange({ date: e.target.value })}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="correction-time" label={t.correctionTime}>
        {(props) => (
          <input
            {...props}
            type="time"
            value={draft.time}
            onChange={(e) => onChange({ time: e.target.value })}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="correction-reason" label={t.reason} hint={t.correctionReasonHint}>
        {(props) => (
          <input
            {...props}
            value={draft.reason}
            onChange={(e) => onChange({ reason: e.target.value })}
            required
            minLength={10}
            maxLength={500}
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}

/** Asks a manager to add a forgotten punch. */
export function CorrectionRequestForm({ today, timezone }: { today: string; timezone: string }) {
  const { messages } = useI18n();
  const t = messages.me;
  const [draft, setDraft] = useState<CorrectionDraft>({
    type: 'check_in',
    date: today,
    time: '',
    reason: '',
  });
  const change = (values: Partial<CorrectionDraft>) =>
    setDraft((current) => ({ ...current, ...values }));
  const submit = useJsonForm({
    path: '/api/me/corrections',
    method: 'POST',
    payload: () => correctionPayload(draft, timezone),
    failure: t.correctionError,
    network: messages.errors.network,
    confirmation: t.correctionSubmitted,
    reset: () => change({ time: '', reason: '' }),
  });

  return (
    <ActionDrawer
      trigger={t.requestCorrection}
      title={t.requestCorrection}
      description={t.correctionsHint}
      closeLabel={messages.common.close}
    >
      <DrawerForm submit={submit} saving={messages.common.saving} label={t.submitCorrection}>
        <CorrectionFields
          draft={draft}
          today={today}
          pending={submit.pending}
          onChange={change}
          t={t}
        />
      </DrawerForm>
    </ActionDrawer>
  );
}
