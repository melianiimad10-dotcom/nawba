'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { PasswordCopy } from './copy';

const completion = { current: 'current-password', replacement: 'new-password' } as const;
const MIN_LENGTH = 12;

function PasswordField({
  id,
  label,
  value,
  onChange,
  current = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  current?: boolean;
}) {
  return (
    <Field id={id} label={label}>
      {(props) => (
        <input
          {...props}
          type="password"
          dir="ltr"
          autoComplete={current ? completion.current : completion.replacement}
          minLength={current ? 8 : MIN_LENGTH}
          maxLength={128}
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

/** New password typed twice. `send` answers with the HTTP status. */
export function PasswordForm({
  askCurrent,
  send,
  onDone,
  refused,
  t,
}: {
  askCurrent: boolean;
  send: (next: string, current: string) => Promise<number>;
  onDone: () => void;
  refused: string;
  t: PasswordCopy;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (next !== again) {
      setError(t.different);
      return;
    }
    setPending(true);
    setError(null);
    const status = await send(next, current).catch(() => 0);
    setPending(false);
    if (status >= 200 && status < 300) onDone();
    else setError(status === 0 || status >= 500 ? t.network : refused);
  }

  return (
    <form className="password-form" onSubmit={onSubmit}>
      <p>{t.hint}</p>
      {askCurrent ? (
        <PasswordField
          id="password-current"
          label={t.current}
          value={current}
          onChange={setCurrent}
          current
        />
      ) : null}
      <PasswordField id="password-next" label={t.next} value={next} onChange={setNext} />
      <PasswordField id="password-again" label={t.again} value={again} onChange={setAgain} />
      <FormFeedback error={error} />
      <Button type="submit" variant="primary" loading={pending}>
        {t.save}
      </Button>
    </form>
  );
}

export async function postPassword(path: string, body: object): Promise<number> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.status;
}
