'use client';

import { useState } from 'react';
import type { MyProfileDto } from '@nawba/shared';
import { Pencil } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { DrawerForm } from '@/components/ui/submit-actions';
import { useJsonForm } from '@/lib/use-json-form';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';

type ProfileDraft = {
  phone: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

function SelfProfileFields({
  form,
  pending,
  onUpdate,
  t,
}: {
  form: ProfileDraft;
  pending: boolean;
  onUpdate: (field: keyof ProfileDraft, value: string) => void;
  t: Messages['me'];
}) {
  return (
    <>
      <Field id="me-phone" label={t.phone}>
        {(props) => (
          <input
            {...props}
            dir="ltr"
            value={form.phone}
            onChange={(e) => onUpdate('phone', e.target.value)}
            disabled={pending}
          />
        )}
      </Field>
      <Field id="me-address" label={t.address}>
        {(props) => (
          <input
            {...props}
            value={form.address}
            onChange={(e) => onUpdate('address', e.target.value)}
            disabled={pending}
          />
        )}
      </Field>
      <Field id="me-emergency-name" label={t.emergencyContactName}>
        {(props) => (
          <input
            {...props}
            value={form.emergencyContactName}
            onChange={(e) => onUpdate('emergencyContactName', e.target.value)}
            disabled={pending}
          />
        )}
      </Field>
      <Field id="me-emergency-phone" label={t.emergencyContactPhone}>
        {(props) => (
          <input
            {...props}
            dir="ltr"
            value={form.emergencyContactPhone}
            onChange={(e) => onUpdate('emergencyContactPhone', e.target.value)}
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}

/** Draft state for the employee's editable contact details. */
function useSelfProfileDraft(employee: NonNullable<MyProfileDto['employee']>) {
  const [form, setForm] = useState<ProfileDraft>({
    phone: employee.phone ?? '',
    address: employee.address ?? '',
    emergencyContactName: employee.emergencyContactName ?? '',
    emergencyContactPhone: employee.emergencyContactPhone ?? '',
  });

  function update(field: keyof ProfileDraft, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return { form, update };
}

/** Submit state and API handler for a self profile update. */
function useSubmitProfile(draft: ReturnType<typeof useSelfProfileDraft>, messages: Messages) {
  const t = messages.me;
  return useJsonForm({
    path: '/api/me/profile',
    method: 'PATCH',
    payload: () => ({
      phone: draft.form.phone.trim(),
      address: draft.form.address.trim(),
      emergencyContactName: draft.form.emergencyContactName.trim(),
      emergencyContactPhone: draft.form.emergencyContactPhone.trim(),
    }),
    failure: t.profileError,
    network: messages.errors.network,
    confirmation: t.profileSaved,
  });
}

/** Drawer button and form allowing employees to update their own contact details. */
export function SelfProfileForm({
  employee,
}: {
  employee: NonNullable<MyProfileDto['employee']>;
}) {
  const { messages } = useI18n();
  const t = messages.me;
  const [open, setOpen] = useState(false);
  const draft = useSelfProfileDraft(employee);
  const submit = useSubmitProfile(draft, messages);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        leadingIcon={<Pencil size={16} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        {t.editProfile}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.profileTitle}
        description={t.profileHint}
        closeLabel={messages.common.close}
      >
        <DrawerForm submit={submit} saving={t.saving} label={t.saveProfile}>
          <SelfProfileFields
            form={draft.form}
            pending={submit.pending}
            onUpdate={draft.update}
            t={t}
          />
        </DrawerForm>
      </Drawer>
    </>
  );
}
