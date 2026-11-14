'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';

type Kind = 'correction' | 'leave' | 'overtime';

export function DecisionButtons({
  kind,
  id,
}: {
  kind: Kind;
  id: string;
}) {
  const router = useRouter();
  const { messages } = useI18n();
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
      const response = await fetch(
        `/api/requests/${id}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind,
            action,
            note: note.trim() || undefined,
          }),
        },
      );

      if (!response.ok) {
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.error,
        );
        return;
      }

      setSuccess(
        action === 'approve' ? t.approved : t.rejected,
      );
      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="decision-actions">
      <input
        className="decision-note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t.note}
        aria-label={t.note}
        maxLength={500}
        disabled={pending !== null}
      />
      <div className="form-actions">
        <Button
          type="button"
          variant="primary"
          size="sm"
          loading={pending === 'approve'}
          disabled={pending !== null}
          onClick={() => decide('approve')}
        >
          {pending === 'approve'
            ? messages.common.saving
            : t.approve}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          loading={pending === 'reject'}
          disabled={pending !== null}
          onClick={() => decide('reject')}
        >
          {pending === 'reject'
            ? messages.common.saving
            : t.reject}
        </Button>
      </div>
      {success ? (
        <p className="alert alert-success" role="status">
          {success}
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
