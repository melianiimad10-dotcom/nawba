'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { useI18n } from '@/lib/i18n/client';

export function RefreshButton() {
  const router = useRouter();
  const { messages } = useI18n();
  const [pending, startTransition] = useTransition();

  return (
    <button
      className="button button-ghost button-small"
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending
        ? messages.dashboard.refreshing
        : messages.dashboard.refresh}
    </button>
  );
}
