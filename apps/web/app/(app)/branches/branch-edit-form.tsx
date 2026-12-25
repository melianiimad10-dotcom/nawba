'use client';

import { useState } from 'react';
import type { BranchListItem } from '@nawba/shared';
import { Pencil } from '@/components/icons';
import { ActionDrawer } from '@/components/ui/action-drawer';
import { Field } from '@/components/ui/field';
import { SubmitActions } from '@/components/ui/submit-actions';
import { WILAYAS, wilayaAt } from '@/lib/geo/wilayas';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import { useJsonForm } from '@/lib/use-json-form';

/** Keep a position that is not in the list as it is. */
const KEEP = 'keep';

function initialPlace({ latitude, longitude }: BranchListItem): string {
  if (latitude == null) return '';
  return String(wilayaAt(latitude, longitude) ?? KEEP);
}

/** Position to send for a chosen wilaya; nothing when it did not change. */
function positionOf(place: string) {
  if (place === KEEP) return {};
  const wilaya = WILAYAS.find(([code]) => String(code) === place);
  return { latitude: wilaya?.[3] ?? null, longitude: wilaya?.[4] ?? null };
}

const EMPTY = { name: '', address: '', place: '' };

/** Draft and submission, for a branch that exists or a new one. */
function useBranchForm(
  messages: Messages,
  target: { branch: BranchListItem } | { organizationId: string },
) {
  const t = messages.branches;
  const branch = 'branch' in target ? target.branch : null;
  const saved = branch
    ? { name: branch.name, address: branch.address ?? '', place: initialPlace(branch) }
    : EMPTY;
  const [draft, setDraft] = useState(saved);
  const address = draft.address.trim();
  const submit = useJsonForm({
    path: branch ? `/api/branches/${branch.id}` : '/api/branches',
    method: branch ? 'PATCH' : 'POST',
    payload: () => ({
      ...('organizationId' in target ? { organizationId: target.organizationId } : {}),
      name: draft.name.trim(),
      ...(branch || address ? { address: address || null } : {}),
      ...(draft.place === saved.place ? {} : positionOf(draft.place)),
    }),
    failure: branch ? t.updateError : t.createError,
    network: messages.errors.network,
    confirmation: branch ? t.branchUpdated : t.branchCreated,
    reset: branch ? undefined : () => setDraft(EMPTY),
  });
  const change = (values: Partial<typeof EMPTY>) =>
    setDraft((current) => ({ ...current, ...values }));
  return { ...draft, change, submit };
}

/** Fields of a branch and the button that saves them. */
function BranchFields({
  form,
  arabic,
  name,
  label,
  t,
}: {
  form: ReturnType<typeof useBranchForm>;
  arabic: boolean;
  name: string;
  label: string;
  t: Messages['branches'];
}) {
  return (
    <form className="form" onSubmit={form.submit.onSubmit}>
      <Field id="branch-name" label={name}>
        {(props) => (
          <input
            {...props}
            value={form.name}
            onChange={(event) => form.change({ name: event.target.value })}
            required
            minLength={2}
            maxLength={120}
            disabled={form.submit.pending}
          />
        )}
      </Field>

      <Field id="branch-address" label={t.address}>
        {(props) => (
          <input
            {...props}
            value={form.address}
            onChange={(event) => form.change({ address: event.target.value })}
            maxLength={255}
            disabled={form.submit.pending}
          />
        )}
      </Field>

      <Field id="branch-place" label={t.mapPosition}>
        {(props) => (
          <select
            {...props}
            value={form.place}
            onChange={(event) => form.change({ place: event.target.value })}
            disabled={form.submit.pending}
          >
            <option value="">{t.mapPositionNone}</option>
            {form.place === KEEP ? <option value={KEEP}>{t.mapPositionKeep}</option> : null}
            {WILAYAS.map(([code, french, name]) => (
              <option key={code} value={code}>
                {String(code).padStart(2, '0')} · {arabic ? name : french}
              </option>
            ))}
          </select>
        )}
      </Field>

      <SubmitActions submit={form.submit} saving={t.saving} label={label} />
    </form>
  );
}

/** Drawer to change a branch. */
export function BranchEditForm({ branch }: { branch: BranchListItem }) {
  const { messages, locale } = useI18n();
  const t = messages.branches;
  const form = useBranchForm(messages, { branch });
  return (
    <ActionDrawer
      trigger={
        <>
          <Pencil size={16} aria-hidden="true" /> {t.editTitle}
        </>
      }
      title={t.editTitle}
      description={branch.name}
      closeLabel={messages.common.close}
    >
      <BranchFields
        form={form}
        arabic={locale === 'ar'}
        name={t.name}
        label={t.saveBranch}
        t={t}
      />
    </ActionDrawer>
  );
}

/** Drawer to add a branch. The API checks that it is the caller's organization. */
export function BranchCreateForm({
  organizationId,
  main = false,
}: {
  organizationId: string;
  main?: boolean;
}) {
  const { messages, locale } = useI18n();
  const t = messages.branches;
  const form = useBranchForm(messages, { organizationId });
  return (
    <ActionDrawer
      trigger={t.createTitle}
      main={main}
      title={t.createTitle}
      closeLabel={messages.common.close}
    >
      <BranchFields
        form={form}
        arabic={locale === 'ar'}
        name={t.placeName}
        label={t.createBranch}
        t={t}
      />
    </ActionDrawer>
  );
}
