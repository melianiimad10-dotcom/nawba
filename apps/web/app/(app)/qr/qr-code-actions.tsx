'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, RefreshCw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';

export function QrCodeActions({
  branchId,
  status,
}: {
  branchId: string;
  status: string;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.qr;
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function act(action: 'refresh' | 'disable') {
    setPending(action);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/qr-codes/${branchId}/${action}`,
        { method: 'POST' },
      );

      if (!response.ok) {
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.actionError,
        );
        return;
      }

      setNotice(
        action === 'refresh'
          ? t.refreshSuccess
          : t.disableSuccess,
      );
      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="qr-code-actions stack">
      <div className="form-actions">
        <Button
          type="button"
          variant="primary"
          size="sm"
          loading={pending === 'refresh'}
          disabled={pending !== null}
          leadingIcon={
            <RefreshCw size={16} aria-hidden="true" />
          }
          onClick={() => act('refresh')}
        >
          {pending === 'refresh' ? t.refreshing : t.refresh}
        </Button>

        {status === 'active' ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            loading={pending === 'disable'}
            disabled={pending !== null}
            leadingIcon={
              <AlertCircle size={16} aria-hidden="true" />
            }
            onClick={() => act('disable')}
          >
            {pending === 'disable'
              ? t.disabling
              : t.disable}
          </Button>
        ) : null}
      </div>

      {notice ? (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
