'use client';

import { useRouter } from 'next/navigation';
import { withSyncLock } from '@/lib/offline/sync-lock';
import { Button } from '@/components/ui/button';
import { useEffect, useRef, useState } from 'react';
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

function useOfflineSyncState({ owner }: { owner: AttendanceOwner }) {
  const router = useRouter();

  const [items, setItems] = useState<QueuedAttendanceEvent[]>([]);
  const [legacy, setLegacy] = useState(false);
  const [notice, setNotice] = useState<'idle' | 'working' | 'failed' | 'synced'>('idle');
  const [offline, setOffline] = useState(false);
  const retryNow = useRef<(() => void) | null>(null);
  const { organizationId, employeeId, userId } = owner;

  useEffect(() => {
    let cancelled = false;
    let busy = false;
    const key = JSON.stringify(['nawba:attendance', organizationId, userId, employeeId]);
    function disconnected() {
      setOffline(true);
    }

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
      if (cancelled || busy) return;
      setOffline(!navigator.onLine);
      if (!navigator.onLine) return;
      busy = true;
      try {
        if (!readQueue(activeOwner).some((item) => !item.rejected)) return;
        setNotice('working');
        const result = await withSyncLock(key, async () => (cancelled ? undefined : flushQueue(activeOwner)));
        if (cancelled) return;
        refresh();
        if (!result) {
          setNotice('idle');
          return;
        }
        const remaining = readQueue(activeOwner);
        if (remaining.some((item) => !item.rejected)) setNotice('failed');
        else setNotice(result.synced > 0 && remaining.length === 0 ? 'synced' : 'idle');
        if (result.synced) router.refresh();
      } catch {
        if (!cancelled) setNotice('failed');
      } finally {
        busy = false;
      }
    }
    refresh();
    retryNow.current = sync;
    queueMicrotask(() => void sync());
    window.addEventListener('offline', disconnected);
    const retry = window.setInterval(sync, 30_000);
    window.addEventListener('online', sync);
    window.addEventListener('storage', refresh);
    window.addEventListener(QUEUE_CHANGE_EVENT, refresh);
    return () => {
      cancelled = true;
      retryNow.current = null;
      window.removeEventListener('offline', disconnected);
      window.clearInterval(retry);
      window.removeEventListener('online', sync);
      window.removeEventListener('storage', refresh);
      window.removeEventListener(QUEUE_CHANGE_EVENT, refresh);
    };
  }, [organizationId, employeeId, userId, router]);

  return { notice, items, setNotice, legacy, offline, retryNow, owner };
}

export function OfflineSync(props: Parameters<typeof useOfflineSyncState>[0]) {
  const { messages, locale } = useI18n();
  const model = useOfflineSyncState(props);
  const { notice, items, setNotice, legacy, offline, retryNow, owner } = model;
  useEffect(() => {
    if (notice !== 'synced') return;
    if (items.length) {
      setNotice('idle');
      return;
    }
    const timer = window.setTimeout(() => setNotice('idle'), 6000);
    return () => window.clearTimeout(timer);
  }, [notice, items.length]);

  const t = messages.offline;
  const rejected = items.filter((item) => item.rejected);
  const pending = items.length - rejected.length;
  if (!items.length && !legacy && notice !== 'synced') return null;
  return (
    <aside className="offline-banner" aria-live="polite">
      {!items.length && notice === 'synced' && <p role="status">{t.synced}</p>}
      {pending > 0 && (
        <div>
          <p>{interpolate(t.pending, { count: pending })}</p>
          {offline ? (
            <p>{t.pageTitle}</p>
          ) : (
            <>
              {notice === 'failed' && <p>{t.error}</p>}
              <Button size="sm" loading={notice === 'working'} onClick={() => retryNow.current?.()}>
                {t.retry}
              </Button>
            </>
          )}
        </div>
      )}
      {legacy && <p>{t.legacy}</p>}
      {rejected.length > 0 && (
        <>
          <p>{t.review}</p>
          <ul>
            {rejected.map((item) => (
              <li key={item.id}>
                {messages.me[actionLabels[item.type]]} ·{' '}
                <time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString(locale)}</time>{' '}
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
