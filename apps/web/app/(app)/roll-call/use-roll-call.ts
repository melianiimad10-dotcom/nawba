'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RollCallDto } from '@nawba/shared';
import { MARK_LIMIT } from './model';

const POLL_MS = 10_000;
const TIMEOUT_MS = 10_000;
/** A punch cannot be erased: a slip of the thumb can be cancelled first. */
const HOLD_MS = 4000;

export type Failure = 'session' | 'network' | null;

/** Sends JSON and returns the answer, or null when it was not accepted. */
export async function send<T>(path: string, method: 'POST' | 'PUT', body: object): Promise<T | null> {
  try {
    const response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      // The last arrivals leave even if the page is closed.
      keepalive: true,
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Reads the roll again. An answer older than the last request is ignored. */
function useReading(initial: RollCallDto, branchId: string | null) {
  const [roll, setRoll] = useState(initial);
  const [failure, setFailure] = useState<Failure>(null);
  const latest = useRef(0);
  const { open, date } = initial;

  const refresh = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    const query = new URLSearchParams();
    if (branchId) query.set('branchId', branchId);
    // Without a date the page follows the calendar after midnight.
    if (!open) query.set('date', date);
    const answer = await fetch(`/api/roll-call?${query}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
      .then(async (response) => {
        if (response.status === 401) return 'session' as const;
        return response.ok ? ((await response.json()) as RollCallDto) : ('network' as const);
      })
      .catch(() => 'network' as const);
    if (request !== latest.current) return;
    setFailure(typeof answer === 'string' ? answer : null);
    if (typeof answer !== 'string') setRoll(answer);
  }, [branchId, date, open]);

  useEffect(() => {
    if (!open) return;
    const read = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(read, POLL_MS);
    document.addEventListener('visibilitychange', read);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, [open, refresh]);

  return { roll, failure, refresh };
}

export type MarkProblem = { kind: 'failed' } | { kind: 'closed'; people: number } | null;

/** Records arrivals: one by one after a short delay, or a whole list at once. */
function useMarking(refresh: () => Promise<void>) {
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<MarkProblem>(null);
  const queue = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const record = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setProblem(null);
      setSending((current) => new Set([...current, ...ids]));
      let closed = 0;
      let failed = false;
      for (let from = 0; from < ids.length && !failed; from += MARK_LIMIT) {
        const answer = await send<{ closed: string[] }>('/api/roll-call/present', 'POST', {
          employeeIds: ids.slice(from, from + MARK_LIMIT),
        });
        if (answer) closed += answer.closed.length;
        else failed = true;
      }
      await refresh();
      setSending((current) => new Set([...current].filter((id) => !ids.includes(id))));
      if (failed) setProblem({ kind: 'failed' });
      else if (closed > 0) setProblem({ kind: 'closed', people: closed });
    },
    [refresh],
  );

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const ids = [...queue.current];
    queue.current.clear();
    setHeld(new Set());
    return record(ids);
  }, [record]);

  useEffect(() => {
    const leave = () => void flush();
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [flush]);

  const change = (id: string, add: boolean) => {
    if (add) queue.current.add(id);
    else queue.current.delete(id);
    setHeld(new Set(queue.current));
    clearTimeout(timer.current);
    if (queue.current.size > 0) timer.current = setTimeout(() => void flush(), HOLD_MS);
  };

  return {
    held,
    sending,
    problem,
    hold: (id: string) => change(id, true),
    cancel: (id: string) => change(id, false),
    record,
  };
}

/** The roll of one day, kept up to date, and the arrivals recorded on it. */
export function useRollCall(initial: RollCallDto, branchId: string | null) {
  const reading = useReading(initial, branchId);
  return { ...reading, ...useMarking(reading.refresh) };
}

export type RollCallControls = ReturnType<typeof useRollCall>;
