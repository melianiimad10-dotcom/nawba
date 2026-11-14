'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem } from '@workforce/shared';
import { Pencil } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

export function BranchEditForm({
  branch,
}: {
  branch: BranchListItem;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.branches;
  const [open, setOpen] = useState(false);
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
      const response = await fetch(
        `/api/branches/${branch.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            address: address.trim() || null,
          }),
        },
      );

      if (!response.ok) {
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.updateError,
        );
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
        <form className="form" onSubmit={onSubmit}>
          <Field id="branch-name" label={t.name}>
            {(props) => (
              <input
                {...props}
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={120}
                disabled={pending}
              />
            )}
          </Field>

          <Field id="branch-address" label={t.address}>
            {(props) => (
              <input
                {...props}
                value={address}
                onChange={(event) =>
                  setAddress(event.target.value)
                }
                maxLength={255}
                disabled={pending}
              />
            )}
          </Field>

          <div className="form-actions">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={pending}
              disabled={pending}
            >
              {pending ? t.saving : t.saveBranch}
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
      </Drawer>
    </>
  );
}
