'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { LeaveTypeDto } from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

export function LeaveRequestForm({
  leaveTypes,
}: {
  leaveTypes: LeaveTypeDto[];
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.me;
  const today = new Date().toISOString().slice(0, 10);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    leaveTypeId: leaveTypes[0]?.id ?? '',
    startDate: today,
    endDate: today,
    reason: '',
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
      const response = await fetch('/api/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leaveTypeId: form.leaveTypeId,
          startDate: form.startDate,
          endDate: form.endDate,
          reason: form.reason.trim(),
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
                : t.leaveError,
        );
        return;
      }

      setSuccess(t.leaveSubmitted);
      setForm((current) => ({ ...current, reason: '' }));
      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(false);
    }
  }

  if (leaveTypes.length === 0) {
    return (
      <Button type="button" variant="secondary" size="sm" disabled>
        {t.requestLeave}
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
      >
        {t.requestLeave}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.requestLeave}
        description={t.leaveHint}
        closeLabel={messages.common.close}
      >
        <form className="form" onSubmit={onSubmit}>
          <Field id="leave-type" label={t.leaveType}>
            {(props) => (
              <select
                {...props}
                value={form.leaveTypeId}
                onChange={(event) =>
                  update('leaveTypeId', event.target.value)
                }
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
                onChange={(event) =>
                  update('startDate', event.target.value)
                }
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
                onChange={(event) =>
                  update('endDate', event.target.value)
                }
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
                onChange={(event) =>
                  update('reason', event.target.value)
                }
                required
                minLength={5}
                maxLength={500}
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
              {pending
                ? messages.common.saving
                : t.submitLeave}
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
