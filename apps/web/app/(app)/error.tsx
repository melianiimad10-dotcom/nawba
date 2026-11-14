'use client';

import { useEffect } from 'react';
import { useI18n } from '@/lib/i18n/client';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { messages } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="stack">
      <div className="alert alert-danger" role="alert">
        {messages.errors.generic}
      </div>
      <div>
        <button
          className="button button-primary"
          type="button"
          onClick={reset}
        >
          {messages.common.retry}
        </button>
      </div>
    </div>
  );
}
