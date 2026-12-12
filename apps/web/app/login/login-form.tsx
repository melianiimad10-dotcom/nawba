'use client';

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { FormFeedback } from '@/components/ui/form-feedback';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export function LoginForm() {
  const [visible, setVisible] = useState(false);
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.login;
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

  return (
    <form className="signin-form" onSubmit={onSubmit} noValidate>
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

      <FormFeedback error={error} />

      <Button
        type="submit"
        variant="primary"
        fullWidth
        loading={pending}
        disabled={pending}
      >
        {pending ? t.submitting : t.submit}
        {!pending && <ArrowRight size={20} aria-hidden="true" />}
      </Button>
    </form>
  );
}
