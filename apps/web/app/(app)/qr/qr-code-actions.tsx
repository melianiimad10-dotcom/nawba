'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, RefreshCw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';

/** Action state and API handler for a branch QR code. */
function useQrCodeActions(branchId: string, messages: Messages) {
  const router = useRouter();
  const t = messages.qr;
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function act(action: 'refresh' | 'disable') {
    setPending(action);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/qr-codes/${branchId}/${action}`, {
        method: 'POST',
      });

      if (!response.ok) {
        setError(
          resolveApiErrorMessage(
            response.status,
            messages.errors,
            t.actionError,
          ),
        );
        return;
      }

      setNotice(
        action === 'refresh' ? t.refreshSuccess : t.disableSuccess,
      );
      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(null);
    }
  }

  return { pending, error, notice, act };
}

export function QrCodeActions({
  branchId,
  status,
}: {
  branchId: string;
  status: string;
}) {
  const { messages } = useI18n();
  const t = messages.qr;
  const state = useQrCodeActions(branchId, messages);

  return (
    <div className="qr-code-actions stack">
      <div className="form-actions">
        <Button
          type="button"
          variant="primary"
          size="sm"
          loading={state.pending === 'refresh'}
          disabled={state.pending !== null}
          leadingIcon={<RefreshCw size={16} aria-hidden="true" />}
          onClick={() => state.act('refresh')}
        >
          {state.pending === 'refresh' ? t.refreshing : t.refresh}
        </Button>

        {status === 'active' ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            loading={state.pending === 'disable'}
            disabled={state.pending !== null}
            leadingIcon={<AlertCircle size={16} aria-hidden="true" />}
            onClick={() => state.act('disable')}
          >
            {state.pending === 'disable' ? t.disabling : t.disable}
          </Button>
        ) : null}
      </div>

      <FormFeedback error={state.error} success={state.notice} />
    </div>
  );
}
