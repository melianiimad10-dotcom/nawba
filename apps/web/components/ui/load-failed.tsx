'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { Button } from './button';

/** What could not be read says so: an empty list would look like an answer. */
export function LoadFailed() {
  const router = useRouter();
  const { messages } = useI18n();
  const [pending, startTransition] = useTransition();
  return (
    <div className="alert alert-danger" role="alert">
      <p>{messages.errors.loadFailed}</p>
      <Button
        size="sm"
        loading={pending}
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {messages.errors.retry}
      </Button>
    </div>
  );
}
