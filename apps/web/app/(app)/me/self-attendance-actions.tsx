'use client';

import { matchesReceipt } from '@/lib/offline/receipt';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type {
  AttendanceEventType,
  AttendanceOwner,
  MyAttendanceDayDto,
} from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import type { Messages } from '@/lib/i18n/types';
import { useI18n } from '@/lib/i18n/client';
import {
  enqueueAttendanceEvent,
  readQueue,
  QUEUE_CHANGE_EVENT,
  type QueuedAttendanceEvent,
} from '@/lib/offline/queue';

function availableAttendanceActions(
  today: MyAttendanceDayDto,
  localEvents: QueuedAttendanceEvent[],
  t: Messages['me'],
): Array<{ type: AttendanceEventType; label: string; primary?: boolean }> {
  const localDay = localEvents.filter((item) => item.attendanceDate === today.date);
  const checkedIn =
    today.checkInAt !== null || localDay.some((item) => item.type === 'check_in');
  const checkedOut =
    today.checkOutAt !== null || localDay.some((item) => item.type === 'check_out');
  if (!checkedIn) {
    return [{ type: 'check_in', label: t.checkIn, primary: true }];
  }
  if (checkedOut) return [];
  return [
    { type: 'break_start', label: t.breakStart },
    { type: 'break_end', label: t.breakEnd },
    { type: 'temporary_exit', label: t.temporaryExit },
    { type: 'return', label: t.return },
    { type: 'check_out', label: t.checkOut, primary: true },
  ];
}

/** Keeps the queued offline events for the current owner in sync. */
function useQueuedEvents(owner: AttendanceOwner) {
  const [localEvents, setLocalEvents] = useState<QueuedAttendanceEvent[]>([]);
  const { organizationId, employeeId, userId } = owner;

  useEffect(() => {
    const refresh = () => {
      try {
        setLocalEvents(
          readQueue({ organizationId, employeeId, userId }).filter(
            (item) => !item.rejected,
          ),
        );
      } catch {
        setLocalEvents([]);
      }
    };
    refresh();
    window.addEventListener(QUEUE_CHANGE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(QUEUE_CHANGE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [organizationId, employeeId, userId]);

  return localEvents;
}

/** Submit state and online/offline recording handler for self attendance. */
function useRecordAttendance(
  owner: AttendanceOwner,
  today: MyAttendanceDayDto,
  localEvents: QueuedAttendanceEvent[],
  messages: Messages,
) {
  const router = useRouter();
  const t = messages.me;
  const offline = messages.offline;
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [queuedId, setQueuedId] = useState<string | null>(null);

  function queueOffline(event: {
    type: AttendanceEventType;
    occurredAt: string;
  }) {
    try {
      const saved = enqueueAttendanceEvent(owner, { ...event, attendanceDate: today.date });
      setQueuedId(saved.id);
    } catch {
      setError(offline.storageError);
    }
  }

  async function record(type: AttendanceEventType) {
    const event = { type, occurredAt: new Date().toISOString() };
    setQueuedId(null);
    setPending(type);
    setError(null);
    setSuccess(null);
    if (!navigator.onLine || localEvents.length > 0) {
      queueOffline(event);
      setPending(null);
      return;
    }
    try {
      const response = await fetch('/api/me/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...event, expectedOwner: owner }),
      });
      if (response.status >= 500) {
        queueOffline(event);
        return;
      }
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
      const payload: unknown = await response.json().catch(() => null);
      if (!matchesReceipt(payload, owner.employeeId, event)) {
        setError(t.actionUnconfirmed);
        router.refresh();
        return;
      }
      setSuccess(t.actionSuccess);
      router.refresh();
    } catch {
      queueOffline(event);
    } finally {
      setPending(null);
    }
  }

  const queued = queuedId && localEvents.some((item) => item.id === queuedId);
  return { pending, error, success: queued ? offline.queued : success, record };
}

/** Self-service check-in, break, exit, and check-out buttons with offline queueing. */
export function SelfAttendanceActions({
  today,
  owner,
}: {
  owner: AttendanceOwner;
  today: MyAttendanceDayDto;
}) {
  const { messages } = useI18n();
  const t = messages.me;
  const localEvents = useQueuedEvents(owner);
  const state = useRecordAttendance(owner, today, localEvents, messages);
  const actions = availableAttendanceActions(today, localEvents, t);

  return (
    <div className="stack">
      {actions.length === 0 ? (
        <p className="muted">{messages.status[today.status]}</p>
      ) : (
        <div className="me-attendance-actions">
          {actions.map((action) => (
            <Button
              key={action.type}
              type="button"
              variant={action.primary ? 'primary' : 'secondary'}
              size="sm"
              loading={state.pending === action.type}
              disabled={state.pending !== null}
              onClick={() => state.record(action.type)}
            >
              {state.pending === action.type ? t.working : action.label}
            </Button>
          ))}
        </div>
      )}
      <FormFeedback error={state.error} success={state.success} />
    </div>
  );
}
