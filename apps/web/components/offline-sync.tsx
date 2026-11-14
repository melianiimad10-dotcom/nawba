'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { interpolate } from '@/lib/i18n/interpolate';
import { useI18n } from '@/lib/i18n/client';
import {
  QUEUE_CHANGE_EVENT,
  flushQueue,
  readQueue,
} from '@/lib/offline/queue';

export function OfflineSync() {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.offline;
  const [pending, setPending] = useState(0);
  const syncing = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function sync() {
      if (syncing.current) {
        return;
      }

      syncing.current = true;

      try {
        const result = await flushQueue();
        if (cancelled) {
          return;
        }

        setPending(result.remaining);
        if (result.synced > 0) {
          router.refresh();
        }
      } finally {
        syncing.current = false;
      }
    }

    function refresh() {
      setPending(readQueue().length);
    }

    refresh();

    if (navigator.onLine) {
      void sync();
    }

    window.addEventListener('online', sync);
    window.addEventListener(QUEUE_CHANGE_EVENT, refresh);

    return () => {
      cancelled = true;
      window.removeEventListener('online', sync);
      window.removeEventListener(QUEUE_CHANGE_EVENT, refresh);
    };
  }, [router]);

  if (pending === 0) {
    return null;
  }

  return (
    <div className="offline-banner" role="status">
      {interpolate(t.pending, { count: String(pending) })}
    </div>
  );
}
