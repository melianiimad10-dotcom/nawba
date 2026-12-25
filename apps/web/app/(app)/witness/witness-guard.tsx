'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useI18n } from '@/lib/i18n/client';
import type { WitnessOwner } from '@/lib/witness/store';
import { useWitnessRecord } from '@/lib/witness/use-record';
import { alarmCopy } from './alarm-copy';

const FALLBACK_DELAY_MS = 2000;

/** Run once the page is idle; Safari has no requestIdleCallback. */
function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(task);
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, FALLBACK_DELAY_MS);
  return () => window.clearTimeout(id);
}

/**
 * Makes this browser a witness of the register, on every page. The checking
 * code is loaded only when the page is idle. Shows nothing unless the
 * register contradicts what this browser kept.
 */
export function WitnessGuard({ userId, organizationId }: WitnessOwner) {
  const { locale } = useI18n();
  const conflict = useWitnessRecord({ userId, organizationId })?.conflict;

  useEffect(() => {
    let cancel = () => {};
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      cancel();
      cancel = whenIdle(() => {
        void import('@/lib/witness/watch')
          .then(({ watchRegister }) => watchRegister({ userId, organizationId }))
          // The code could not be loaded: the next visit tries again.
          .catch(() => undefined);
      });
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => {
      cancel();
      document.removeEventListener('visibilitychange', check);
    };
  }, [userId, organizationId]);

  if (!conflict) return null;
  const t = alarmCopy[locale];
  const { title, text } = t.kinds[conflict.kind];
  return (
    <div className="alert alert-danger" role="alert">
      <strong>{title}</strong>
      <p>{text}</p>
      <Link href="/witness">{t.open}</Link>
    </div>
  );
}
