'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n/client';

export function LogoutButton() {
  const router = useRouter();
  const { messages } = useI18n();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <button
      className="button button-ghost button-small"
      type="button"
      onClick={logout}
      disabled={pending}
      aria-busy={pending || undefined}
    >
      {pending
        ? messages.common.loggingOut
        : messages.common.logout}
    </button>
  );
}
