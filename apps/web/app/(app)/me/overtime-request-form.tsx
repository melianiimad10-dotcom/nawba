'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

export function OvertimeRequestForm() {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.me;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    minutes: '60',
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
      const response = await fetch('/api/overtime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: form.date,
          minutes: Number(form.minutes),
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
                : t.overtimeError,
        );
        return;
      }

      setSuccess(t.overtimeSubmitted);
      setForm((current) => ({ ...current, reason: '' }));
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
        onClick={() => setOpen(true)}
      >
        {t.submitOvertime}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.overtimeTitle}
        description={t.overtimeHint}
        closeLabel={messages.common.close}
      >
        <form className="form" onSubmit={onSubmit}>
          <Field id="overtime-date" label={t.overtimeDate}>
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.date}
                onChange={(event) =>
                  update('date', event.target.value)
                }
                required
                disabled={pending}
              />
            )}
          </Field>

          <Field
            id="overtime-minutes"
            label={t.overtimeMinutes}
          >
            {(props) => (
              <input
                {...props}
                type="number"
                min={15}
                max={1440}
                value={form.minutes}
                onChange={(event) =>
                  update('minutes', event.target.value)
                }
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
                : t.submitOvertime}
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
