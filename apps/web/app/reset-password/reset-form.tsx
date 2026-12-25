'use client';

import { useEffect, useState } from 'react';
import type { PasswordCopy } from '@/components/password/copy';
import { PasswordForm, postPassword } from '@/components/password/password-form';
import { ButtonLink } from '@/components/ui/button-link';

const MIN_TOKEN_LENGTH = 32;

export function ResetForm({ t }: { t: PasswordCopy }) {
  const [token, setToken] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Read once, then removed from the address bar and the history.
  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (value) window.history.replaceState(null, '', window.location.pathname);
    setToken((known) => known || value);
  }, []);

  if (done) {
    return (
      <div className="reset-done" role="status">
        <p>{t.done}</p>
        <ButtonLink href="/login" variant="primary">
          {t.signIn}
        </ButtonLink>
      </div>
    );
  }
  if (token === null) return null;
  if (token.length < MIN_TOKEN_LENGTH) return <p role="alert">{t.expired}</p>;
  return (
    <PasswordForm
      askCurrent={false}
      refused={t.expired}
      send={(newPassword) =>
        postPassword('/api/auth/password-reset', { token, newPassword })
      }
      onDone={() => setDone(true)}
      t={t}
    />
  );
}
