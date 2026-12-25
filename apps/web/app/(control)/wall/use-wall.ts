'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { findArrivals, type Arrival, type WallSnapshot } from '@/lib/wall';

/** Keep the former groups when nothing changed, so that nothing is drawn again. */
function keepSame(before: WallSnapshot | null, next: WallSnapshot): WallSnapshot {
  const same = before && JSON.stringify(before.groups) === JSON.stringify(next.groups);
  return same ? { ...next, groups: before.groups } : next;
}

const POLL_MS = 4000;
const TIMEOUT_MS = 8000;
/** Three missed answers: the screen must stop calling itself live. */
const STALE_MS = 12_000;

/**
 * Read the presence every few seconds while the page is visible, and report
 * each arrival once. If the right to read is lost, the names leave the screen.
 */
export function useWall(initial: WallSnapshot | null, onArrivals: (arrivals: Arrival[]) => void) {
  const [snapshot, setSnapshot] = useState(initial);
  const [stale, setStale] = useState(initial === null);
  const current = useRef(initial);
  const notify = useRef(onArrivals);
  useEffect(() => {
    notify.current = onArrivals;
  });

  useEffect(() => {
    const stop = new AbortController();
    let last = current.current ? Date.now() : -Infinity;
    let busy = false;
    let request: AbortController | null = null;
    const read = async () => {
      if (document.hidden) return;
      setStale(Date.now() - last > STALE_MS);
      if (busy) return;
      busy = true;
      const attempt = new AbortController();
      request = attempt;
      const limit = setTimeout(() => attempt.abort(), TIMEOUT_MS);
      try {
        const response = await fetch('/api/wall', { cache: 'no-store', signal: attempt.signal });
        if (response.status === 401 || response.status === 403) {
          window.location.assign(response.status === 401 ? '/login' : '/dashboard');
          return;
        }
        if (!response.ok) return;
        const next = keepSame(current.current, (await response.json()) as WallSnapshot);
        if (stop.signal.aborted) return;
        const arrivals = findArrivals(current.current, next);
        last = Date.now();
        current.current = next;
        setStale(false);
        setSnapshot(next);
        if (arrivals.length > 0) notify.current(arrivals);
      } catch {
        // The banner tells since when the data has stopped.
      } finally {
        clearTimeout(limit);
        busy = false;
      }
    };
    const timer = setInterval(read, POLL_MS);
    document.addEventListener('visibilitychange', read, { signal: stop.signal });
    if (!current.current) void read();
    return () => {
      stop.abort();
      request?.abort();
      clearInterval(timer);
    };
  }, []);
  return { snapshot, stale };
}

/** A choice remembered on this browser; undefined until it has been read. */
export function useStoredChoice(key: string) {
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    try {
      setChoice(localStorage.getItem(key));
    } catch {
      setChoice(null);
    }
  }, [key]);
  const choose = useCallback(
    (value: string) => {
      setChoice(value);
      try {
        localStorage.setItem(key, value);
      } catch {
        // The choice still holds until the page is closed.
      }
    },
    [key],
  );
  return [choice, choose] as const;
}

/** A media query, true on the server so that the simplest view comes first. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => true);
}
