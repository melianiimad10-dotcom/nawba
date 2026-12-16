'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';

type Kind = 'correction' | 'leave' | 'overtime';

/** Decision state and API handler for one pending request. */
function useDecisionRequest(kind: Kind, id: string, messages: Messages) {
  const router = useRouter();
  const t = messages.requests;
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function decide(action: 'approve' | 'reject') {
    setPending(action);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`/api/requests/${id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          action,
          note: note.trim() || undefined,
        }),
      });

      if (!response.ok) {
        setError(
          resolveApiErrorMessage(response.status, messages.errors, t.error),
        );
        return;
      }

      setSuccess(action === 'approve' ? t.approved : t.rejected);
      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(null);
    }
  }

  return { note, setNote, pending, error, success, decide };
}

export function DecisionButtons({
  kind,
  id,
}: {
  kind: Kind;
  id: string;
}) {
  const { messages } = useI18n();
  const t = messages.requests;
  const state = useDecisionRequest(kind, id, messages);

  return (
    <div className="decision-actions">
      <input
        className="decision-note"
        value={state.note}
        onChange={(event) => state.setNote(event.target.value)}
        placeholder={t.note}
        aria-label={t.note}
        maxLength={500}
        disabled={state.pending !== null}
      />
      <div className="form-actions">
        <Button
          type="button"
          variant="primary"
          size="sm"
          loading={state.pending === 'approve'}
          disabled={state.pending !== null}
          onClick={() => state.decide('approve')}
        >
          {state.pending === 'approve' ? messages.common.saving : t.approve}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          loading={state.pending === 'reject'}
          disabled={state.pending !== null}
          onClick={() => state.decide('reject')}
        >
          {state.pending === 'reject' ? messages.common.saving : t.reject}
        </Button>
      </div>
      <FormFeedback error={state.error} success={state.success} />
    </div>
  );
}
