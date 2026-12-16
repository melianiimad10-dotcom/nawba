'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { AttendanceOwner } from '@nawba/shared';
import { interpolate } from '@/lib/i18n/interpolate';
import { useI18n } from '@/lib/i18n/client';
import {
  QUEUE_CHANGE_EVENT,
  actionLabels,
  flushQueue,
  hasUnassignedEvents,
  readQueue,
  removeEvent,
  type QueuedAttendanceEvent,
} from '@/lib/offline/queue';

export function OfflineSync({ owner }: { owner: AttendanceOwner }) {
  const router = useRouter();
  const { messages, locale } = useI18n();
  const [items, setItems] = useState<QueuedAttendanceEvent[]>([]);
  const [legacy, setLegacy] = useState(false);
  const { organizationId, employeeId, userId } = owner;

  useEffect(() => {
    let cancelled = false;
    let busy = false;
    const activeOwner = { organizationId, employeeId, userId };
    function refresh() {
      try {
        setItems(readQueue(activeOwner));
        setLegacy(hasUnassignedEvents());
      } catch {
        // Browsers with storage disabled cannot have an accessible offline queue.
      }
    }
    async function sync() {
      if (busy || !navigator.onLine) return;
      busy = true;
      try {
        const result = await flushQueue(activeOwner);
        if (!cancelled && result.synced) router.refresh();
      } catch {
        // Keep pending events available when storage is temporarily inaccessible.
      } finally {
        busy = false;
      }
    }
    refresh();
    void sync();
    const retry = window.setInterval(sync, 30_000);
    window.addEventListener('online', sync);
    window.addEventListener('storage', refresh);
    window.addEventListener(QUEUE_CHANGE_EVENT, refresh);
    return () => {
      cancelled = true;
      window.clearInterval(retry);
      window.removeEventListener('online', sync);
      window.removeEventListener('storage', refresh);
      window.removeEventListener(QUEUE_CHANGE_EVENT, refresh);
    };
  }, [organizationId, employeeId, userId, router]);

  const t = messages.offline;
  const rejected = items.filter((item) => item.rejected);
  const pending = items.length - rejected.length;
  if (!items.length && !legacy) return null;
  return (
    <aside className="offline-banner" aria-live="polite">
      {pending > 0 && <p>{interpolate(t.pending, { count: String(pending) })}</p>}
      {legacy && <p>{t.legacy}</p>}
      {rejected.length > 0 && (
        <>
          <p>{t.review}</p>
          <ul>
            {rejected.map((item) => (
              <li key={item.id}>
                {messages.me[actionLabels[item.type]]} ·{' '}
                <time dateTime={item.occurredAt}>
                  {new Date(item.occurredAt).toLocaleString(locale)}
                </time>{' '}
                <button type="button" onClick={() => removeEvent(owner, item.id)}>
                  {t.resolved}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
