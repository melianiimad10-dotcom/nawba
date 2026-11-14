'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { MyProfileDto } from '@workforce/shared';
import { Pencil } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

export function SelfProfileForm({
  employee,
}: {
  employee: NonNullable<MyProfileDto['employee']>;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.me;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    phone: employee.phone ?? '',
    address: employee.address ?? '',
    emergencyContactName: employee.emergencyContactName ?? '',
    emergencyContactPhone: employee.emergencyContactPhone ?? '',
  });

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: form.phone.trim(),
          address: form.address.trim(),
          emergencyContactName:
            form.emergencyContactName.trim(),
          emergencyContactPhone:
            form.emergencyContactPhone.trim(),
        }),
      });

      if (!response.ok) {
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.profileError,
        );
        return;
      }

      setSuccess(t.profileSaved);
      router.refresh();
    } catch {
      setError(messages.errors.network);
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
        {t.editProfile}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.profileTitle}
        description={t.profileHint}
        closeLabel={messages.common.close}
      >
        <form className="form" onSubmit={onSubmit}>
          <Field id="me-phone" label={t.phone}>
            {(props) => (
              <input
                {...props}
                dir="ltr"
                value={form.phone}
                onChange={(event) =>
                  update('phone', event.target.value)
                }
                disabled={pending}
              />
            )}
          </Field>

          <Field id="me-address" label={t.address}>
            {(props) => (
              <input
                {...props}
                value={form.address}
                onChange={(event) =>
                  update('address', event.target.value)
                }
                disabled={pending}
              />
            )}
          </Field>

          <Field
            id="me-emergency-name"
            label={t.emergencyContactName}
          >
            {(props) => (
              <input
                {...props}
                value={form.emergencyContactName}
                onChange={(event) =>
                  update(
                    'emergencyContactName',
                    event.target.value,
                  )
                }
                disabled={pending}
              />
            )}
          </Field>

          <Field
            id="me-emergency-phone"
            label={t.emergencyContactPhone}
          >
            {(props) => (
              <input
                {...props}
                dir="ltr"
                value={form.emergencyContactPhone}
                onChange={(event) =>
                  update(
                    'emergencyContactPhone',
                    event.target.value,
                  )
                }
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
              {pending ? t.saving : t.saveProfile}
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
