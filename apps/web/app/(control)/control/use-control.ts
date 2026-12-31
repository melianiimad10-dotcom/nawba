'use client';

import { useEffect, useRef, useState } from 'react';
import type { LedgerVerification } from '@nawba/shared';
import { listEvents, type ControlSnapshot, type FeedEvent } from '@/lib/control';

const POLL_MS = 3000;
/** Two missed answers: the screen must stop calling itself live. */
const STALE_MS = 9000;

/**
 * Poll the company state and report each new event exactly once. While paused
 * nothing is read; on return the state is read at once, and is not called live
 * before that if it has become old.
 */
export function useControl(
  initial: ControlSnapshot,
  onEvents: (events: FeedEvent[]) => void,
  paused: boolean,
) {
  const [snapshot, setSnapshot] = useState(initial);
  const [stale, setStale] = useState(false);
  const seen = useRef(new Set(listEvents(initial.day).map(({ id }) => id)));
  const last = useRef<number | null>(null);
  const notify = useRef(onEvents);
  useEffect(() => {
    notify.current = onEvents;
  });

  useEffect(() => {
    if (paused) return;
    let stopped = false;
    let busy = false;
    const read = async () => {
      setStale(Date.now() - (last.current ?? Date.now()) > STALE_MS);
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch('/api/control', { cache: 'no-store' });
        if (!response.ok) return;
        const next = (await response.json()) as ControlSnapshot;
        // An answer that arrives during a replay must not touch the screen.
        if (stopped) return;
        last.current = Date.now();
        setStale(false);
        setSnapshot(next);
        const fresh = listEvents(next.day).filter(({ id }) => !seen.current.has(id));
        fresh.forEach(({ id }) => seen.current.add(id));
        if (fresh.length > 0) notify.current(fresh);
      } catch {
        // The stale banner tells how old the data is.
      } finally {
        busy = false;
      }
    };
    // The first page already carries its own state.
    if (last.current !== null) void read();
    else last.current = Date.now();
    const timer = setInterval(read, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [paused]);
  return { snapshot, stale };
}

/** Verify the sealed register on arrival and on demand. */
export function useRegister() {
  const [report, setReport] = useState<LedgerVerification | null>(null);
  const [pending, setPending] = useState(false);
  const verify = async () => {
    setPending(true);
    try {
      const response = await fetch('/api/ledger/verify', { cache: 'no-store' });
      setReport(response.ok ? ((await response.json()) as LedgerVerification) : null);
    } catch {
      setReport(null);
    } finally {
      setPending(false);
    }
  };
  const first = useRef(verify);
  useEffect(() => void first.current(), []);
  return { report, pending, verify };
}
