'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PresenceEvent, PresenceRow, PresenceTimeline } from '@nawba/shared';

const POLL_MS = 4000;
const TIMEOUT_MS = 8000;
/** Three missed readings: the figures can no longer be called live. */
const STALE_MS = 12_000;
/** How often open bars grow. */
const GROW_MS = 5000;

export type FeedStatus = 'past' | 'connecting' | 'live' | 'network' | 'session';
export interface NewEvent {
  row: PresenceRow;
  event: PresenceEvent;
}
export interface Feed {
  data: PresenceTimeline;
  status: FeedStatus;
  /** Last instant the records speak for. It stops when the feed stops. */
  now: number;
  /** Events that appeared with the last change. */
  fresh: NewEvent[];
}

interface Reading {
  data: PresenceTimeline;
  /** Browser clock when it arrived; null for the page's own data. */
  receivedAt: number | null;
  fresh: NewEvent[];
}

/** Events present in `next` only. A new day starts without any. */
export function newEvents(previous: PresenceTimeline, next: PresenceTimeline): NewEvent[] {
  if (previous.date !== next.date) return [];
  const known = new Set(previous.rows.flatMap(({ events }) => events.map(({ id }) => id)));
  return next.rows.flatMap((row) =>
    row.events.filter(({ id }) => !known.has(id)).map((event) => ({ row, event })),
  );
}

/** Server time, carried forward by the browser clock and never past the feed. */
export function knownInstant(
  readAt: string,
  receivedAt: number | null,
  browserNow: number,
): { now: number; stale: boolean } {
  const read = Date.parse(readAt);
  if (receivedAt === null) return { now: read, stale: false };
  const elapsed = Math.max(0, browserNow - receivedAt);
  if (elapsed > STALE_MS) return { now: read, stale: true };
  return { now: read + Math.floor(elapsed / GROW_MS) * GROW_MS, stale: false };
}

function sameRows(a: PresenceTimeline, b: PresenceTimeline): boolean {
  return JSON.stringify(a.rows) === JSON.stringify(b.rows);
}

type Answer = PresenceTimeline | 'session' | 'network';

async function readPresence(): Promise<Answer> {
  try {
    const response = await fetch('/api/attendance/presence', {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 401) return 'session';
    return response.ok ? ((await response.json()) as PresenceTimeline) : 'network';
  } catch {
    return 'network';
  }
}

/** Calls `onAnswer` now, every four seconds while visible, and on return. */
function usePolling(live: boolean, onAnswer: (answer: Answer) => void) {
  const handler = useRef(onAnswer);
  useEffect(() => {
    handler.current = onAnswer;
  });
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      clearTimeout(timer);
      const answer = document.hidden ? null : await readPresence();
      if (stopped) return;
      if (answer) handler.current(answer);
      clearTimeout(timer);
      timer = setTimeout(poll, POLL_MS);
    };
    const wake = () => {
      if (!document.hidden) void poll();
    };
    void poll();
    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [live]);
}

function useBrowserClock(live: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);
  return now;
}

/** The day as last read, refreshed while the page is visible. */
export function usePresence(initial: PresenceTimeline, live: boolean): Feed {
  const router = useRouter();
  const [reading, setReading] = useState<Reading>({ data: initial, receivedAt: null, fresh: [] });
  const [failure, setFailure] = useState<'session' | 'network' | null>(null);
  const browserNow = useBrowserClock(live);

  useEffect(() => {
    if (!live) setReading({ data: initial, receivedAt: null, fresh: [] });
  }, [initial, live]);

  usePolling(live, (answer) => {
    setFailure(typeof answer === 'string' ? answer : null);
    if (typeof answer === 'string') return;
    const { data, fresh } = reading;
    // Unchanged rows keep their identity, so nothing is drawn again for them.
    const changed = data.date !== answer.date || !sameRows(data, answer);
    setReading({
      data: changed ? answer : { ...answer, rows: data.rows },
      receivedAt: Date.now(),
      fresh: changed ? newEvents(data, answer) : fresh,
    });
    // The table and the charts below are rendered by the server.
    if (changed) router.refresh();
  });

  const { data, receivedAt, fresh } = reading;
  const { now, stale } = knownInstant(data.readAt, receivedAt, browserNow);
  return { data, status: feedStatus(live, failure, stale, receivedAt), now, fresh };
}

function feedStatus(
  live: boolean,
  failure: 'session' | 'network' | null,
  stale: boolean,
  receivedAt: number | null,
): FeedStatus {
  if (!live) return 'past';
  if (failure === 'session') return 'session';
  if (receivedAt === null) return failure ?? 'connecting';
  return stale ? 'network' : 'live';
}
