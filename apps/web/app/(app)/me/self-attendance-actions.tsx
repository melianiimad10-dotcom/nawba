'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { MyAttendanceDayDto } from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';
import { enqueueAttendanceEvent } from '@/lib/offline/queue';

export function SelfAttendanceActions({
  today,
}: {
  today: MyAttendanceDayDto;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.me;
  const offline = messages.offline;
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function record(type: string) {
    setPending(type);
    setError(null);
    setSuccess(null);

    if (!navigator.onLine) {
      enqueueAttendanceEvent({ type });
      setSuccess(offline.queued);
      setPending(null);
      return;
    }

    try {
      const response = await fetch('/api/me/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });

      if (response.status >= 500) {
        enqueueAttendanceEvent({ type });
        setSuccess(offline.queued);
        return;
      }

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

      setSuccess(t.actionSuccess);
      router.refresh();
    } catch {
      enqueueAttendanceEvent({ type });
      setSuccess(offline.queued);
    } finally {
      setPending(null);
    }
  }

  const checkedIn = today.checkInAt !== null;
  const checkedOut = today.checkOutAt !== null;
  const actions: Array<{
    type: string;
    label: string;
    primary?: boolean;
  }> = [];

  if (!checkedIn) {
    actions.push({
      type: 'check_in',
      label: t.checkIn,
      primary: true,
    });
  } else if (!checkedOut) {
    actions.push(
      { type: 'break_start', label: t.breakStart },
      { type: 'break_end', label: t.breakEnd },
      { type: 'temporary_exit', label: t.temporaryExit },
      { type: 'return', label: t.return },
      { type: 'check_out', label: t.checkOut, primary: true },
    );
  }

  return (
    <div className="stack">
      {actions.length === 0 ? (
        <p className="muted">
          {messages.status[today.status]}
        </p>
      ) : (
        <div className="me-attendance-actions">
          {actions.map((action) => (
            <Button
              key={action.type}
              type="button"
              variant={action.primary ? 'primary' : 'secondary'}
              size="sm"
              loading={pending === action.type}
              disabled={pending !== null}
              onClick={() => record(action.type)}
            >
              {pending === action.type
                ? t.working
                : action.label}
            </Button>
          ))}
        </div>
      )}

      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="alert alert-success" role="status">
          {success}
        </p>
      ) : null}
    </div>
  );
}
