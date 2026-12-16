'use client';

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { Messages } from '@/lib/i18n/types';

/** Credentials and submit state for the login form. */
function useLoginForm(t: Messages['login']) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        setError(response.status === 401 ? t.invalid : t.genericError);
        return;
      }

      router.replace('/dashboard');
      router.refresh();
    } catch {
      setError(t.connection);
    } finally {
      setPending(false);
    }
  }

  return { email, setEmail, password, setPassword, error, pending, onSubmit };
}

/** Email and password inputs for the login form. */
function LoginFields({
  email,
  setEmail,
  password,
  setPassword,
  pending,
  t,
}: {
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  pending: boolean;
  t: Messages['login'];
}) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Field id="login-email" label={t.email}>
        {(props) => (
          <div className="credential">
            <Mail size={19} aria-hidden="true" />
            <input
              dir="ltr"
              placeholder="name@company.com"
              {...props}
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={pending}
            />
          </div>
        )}
      </Field>

      <Field id="login-password" label={t.password}>
        {(props) => (
          <div className="credential">
            <LockKeyhole size={19} aria-hidden="true" />
            <input
              {...props}
              type={visible ? 'text' : 'password'}
              dir="ltr"
              placeholder="••••••••"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={8}
              disabled={pending}
            />
            <button
              type="button"
              aria-label={visible ? t.hidePassword : t.showPassword}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        )}
      </Field>
    </>
  );
}

export function LoginForm({ t }: { t: Messages['login'] }) {
  const form = useLoginForm(t);

  return (
    <form className="signin-form" onSubmit={form.onSubmit} noValidate>
      <LoginFields
        email={form.email}
        setEmail={form.setEmail}
        password={form.password}
        setPassword={form.setPassword}
        pending={form.pending}
        t={t}
      />

      <FormFeedback error={form.error} />

      <Button
        type="submit"
        variant="primary"
        fullWidth
        loading={form.pending}
        disabled={form.pending}
      >
        {form.pending ? t.submitting : t.submit}
        {!form.pending && <ArrowRight size={20} aria-hidden="true" />}
      </Button>
    </form>
  );
}
