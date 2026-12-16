'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';

export function MarkAllReadButton() {
  const router = useRouter();
  const { messages } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function markAllRead() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch('/api/notifications/read-all', {
        method: 'POST',
      });

      if (!response.ok) {
        setError(
          resolveApiErrorMessage(
            response.status,
            messages.errors,
            messages.errors.generic,
          ),
        );
        return;
      }

      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={pending}
        disabled={pending}
        onClick={markAllRead}
      >
        {pending
          ? messages.common.saving
          : messages.me.markAllRead}
      </Button>
      <FormFeedback error={error} />
    </div>
  );
}
