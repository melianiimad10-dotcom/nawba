'use client';

import { MFA_INVALID, MFA_REQUIRED } from '@nawba/shared';
import { ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { Messages } from '@/lib/i18n/types';

/** Credentials and submit state for the login form. */
function useLoginForm(t: Messages['login']) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/auth/login', {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          ...(code ? { code: code.trim() } : {}),
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        if (body?.code === MFA_REQUIRED) {
          setCode('');
          return;
        }
        if (body?.code === MFA_INVALID) {
          setCode('');
          setError(t.codeInvalid);
          return;
        }
        if (response.status >= 500) setError(t.connection);
        else setError(response.status === 401 ? t.invalid : t.genericError);
        return;
      }

      router.replace('/dashboard');
      router.refresh();
    } catch {
      setError(t.connection);
    } finally {
      clearTimeout(timer);
      setPending(false);
    }
  }

  return {
    email,
    setEmail,
    password,
    setPassword,
    code,
    setCode,
    error,
    pending,
    onSubmit,
  };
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

/** Second step, shown only when the account asks for it. */
function CodeField({
  code,
  setCode,
  pending,
  t,
}: {
  code: string;
  setCode: (value: string) => void;
  pending: boolean;
  t: Messages['login'];
}) {
  return (
    <Field id="login-code" label={t.code} hint={t.codeHint}>
      {(props) => (
        <div className="credential">
          <KeyRound size={19} aria-hidden="true" />
          <input
            {...props}
            dir="ltr"
            name="code"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            maxLength={16}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
            autoFocus
            disabled={pending}
          />
        </div>
      )}
    </Field>
  );
}

export function LoginForm({ t }: { t: Messages['login'] }) {
  const form = useLoginForm(t);

  return (
    <form className="signin-form" onSubmit={form.onSubmit} noValidate>
      {form.code === null ? (
        <LoginFields
          email={form.email}
          setEmail={form.setEmail}
          password={form.password}
          setPassword={form.setPassword}
          pending={form.pending}
          t={t}
        />
      ) : (
        <CodeField
          code={form.code}
          setCode={form.setCode}
          pending={form.pending}
          t={t}
        />
      )}

      <FormFeedback error={form.error} />

      <Button
        type="submit"
        variant="primary"
        fullWidth
        loading={form.pending}
        disabled={form.pending}
      >
        {form.pending
          ? t.submitting
          : form.code === null
            ? t.submit
            : t.codeSubmit}
        {!form.pending && <ArrowRight size={20} aria-hidden="true" />}
      </Button>
    </form>
  );
}
