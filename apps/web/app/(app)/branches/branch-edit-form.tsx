'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem } from '@nawba/shared';
import { Pencil } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';

/** Draft state and submit handler for editing a branch. */
function useBranchEditForm(branch: BranchListItem, messages: Messages) {
  const router = useRouter();
  const t = messages.branches;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? '');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`/api/branches/${branch.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim() || null,
        }),
      });

      if (!response.ok) {
        setError(resolveApiErrorMessage(response.status, messages.errors, t.updateError));
        return;
      }

      setSuccess(t.branchUpdated);
      router.refresh();
    } catch {
      setError(t.updateError);
    } finally {
      setPending(false);
    }
  }

  return {
    pending,
    error,
    success,
    name,
    setName,
    address,
    setAddress,
    onSubmit,
  };
}

/** Drawer body with the branch edit fields and submit state. */
function BranchEditBody({
  form,
  t,
}: {
  form: ReturnType<typeof useBranchEditForm>;
  t: Messages['branches'];
}) {
  return (
    <form className="form" onSubmit={form.onSubmit}>
      <Field id="branch-name" label={t.name}>
        {(props) => (
          <input
            {...props}
            value={form.name}
            onChange={(event) => form.setName(event.target.value)}
            required
            minLength={2}
            maxLength={120}
            disabled={form.pending}
          />
        )}
      </Field>

      <Field id="branch-address" label={t.address}>
        {(props) => (
          <input
            {...props}
            value={form.address}
            onChange={(event) => form.setAddress(event.target.value)}
            maxLength={255}
            disabled={form.pending}
          />
        )}
      </Field>

      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          loading={form.pending}
          disabled={form.pending}
        >
          {form.pending ? t.saving : t.saveBranch}
        </Button>
      </div>

      <FormFeedback error={form.error} success={form.success} />
    </form>
  );
}

export function BranchEditForm({ branch }: { branch: BranchListItem }) {
  const { messages } = useI18n();
  const t = messages.branches;
  const [open, setOpen] = useState(false);
  const form = useBranchEditForm(branch, messages);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        leadingIcon={<Pencil size={16} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        {t.editTitle}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.editTitle}
        description={branch.name}
        closeLabel={messages.common.close}
      >
        <BranchEditBody form={form} t={t} />
      </Drawer>
    </>
  );
}
