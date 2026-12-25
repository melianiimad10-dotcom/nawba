'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PresenceTimeline } from '@nawba/shared';
import { buildReplay, punchesUntil, replayState, type Punch, type Replay } from '@/lib/replay';
import { WaveQueue, type Wave } from '@/lib/replay-waves';

export const SPEEDS = [60, 300, 900] as const;
export type Speed = (typeof SPEEDS)[number];
export type ReplayStatus = 'loading' | 'ready' | 'session' | 'error';

const TIMEOUT_MS = 20_000;
/** Figures move fifteen times a second; the map draws the steps in between. */
const TICK_MS = 66;
/** With reduced motion the state changes twice a second, without transition. */
const STILL_TICK_MS = 500;
/** After a hidden tab or a stall, the replay goes on instead of leaping. */
const MAX_TICK_MS = 600;

type Loaded = { date: string; attempt: number } & (
  | { status: 'ready'; replay: Replay }
  | { status: 'session' | 'error'; replay: null }
);

async function readDay(date: string, signal: AbortSignal) {
  const response = await fetch(`/api/attendance/presence?date=${encodeURIComponent(date)}`, {
    cache: 'no-store',
    signal,
  });
  if (response.status === 401) return { status: 'session' as const, replay: null };
  if (!response.ok) return { status: 'error' as const, replay: null };
  const replay = buildReplay((await response.json()) as PresenceTimeline);
  return { status: 'ready' as const, replay };
}

/** The chosen day. An answer for another day is never shown. */
function useDay(date: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    if (!date) return setLoaded(null);
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), TIMEOUT_MS);
    let left = false;
    readDay(date, request.signal)
      .catch(() => ({ status: 'error' as const, replay: null }))
      .then((answer) => {
        clearTimeout(timer);
        if (!left) setLoaded({ date, attempt, ...answer });
      });
    return () => {
      left = true;
      clearTimeout(timer);
      request.abort();
    };
  }, [date, attempt]);
  const current = loaded?.date === date && loaded.attempt === attempt ? loaded : null;
  const status: ReplayStatus = current?.status ?? 'loading';
  return {
    status,
    replay: current?.replay ?? null,
    retry: useCallback(() => setAttempt((value) => value + 1), []),
  };
}

interface Position {
  replay: Replay;
  at: number;
}

/** Plays a recorded day. The figures come from the instant alone. */
export function useReplay(date: string | null, still: boolean, onWaves: (waves: Wave[]) => void) {
  const { status, replay, retry } = useDay(date);
  const [position, setPosition] = useState<Position | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(300);
  const waves = useRef(new WaveQueue());
  const notify = useRef(onWaves);
  // A position belongs to its day: another day begins at its own opening.
  const at = replay ? (position?.replay === replay ? position.at : replay.opening) : 0;
  // Kept apart from the drawn position, which may be a frame behind.
  const clock = useRef(at);
  useEffect(() => {
    notify.current = onWaves;
  });
  useEffect(() => {
    clock.current = replay?.opening ?? 0;
    waves.current.clear();
    setPlaying(false);
  }, [replay]);

  useEffect(() => {
    if (!playing || !replay) return;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < (still ? STILL_TICK_MS : TICK_MS)) return;
      const from = clock.current;
      const to = Math.min(
        replay.span.end,
        Math.round(from + Math.min(now - last, MAX_TICK_MS) * speed),
      );
      last = now;
      clock.current = to;
      setPosition({ replay, at: to });
      if (!still) {
        const { punches } = replay;
        waves.current.add(punches.slice(punchesUntil(punches, from), punchesUntil(punches, to)));
        const batch = waves.current.take(now);
        if (batch.length > 0) notify.current(batch);
      }
      if (to >= replay.span.end) setPlaying(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, replay, speed, still]);

  const seek = useCallback(
    (to: number) => {
      if (!replay) return;
      const { start, end } = replay.span;
      clock.current = Math.round(Math.min(end, Math.max(start, to)));
      waves.current.clear();
      setPosition({ replay, at: clock.current });
    },
    [replay],
  );
  const toggle = useCallback(() => {
    if (!replay) return;
    if (!playing && clock.current >= replay.span.end) seek(replay.opening);
    setPlaying(!playing);
  }, [replay, playing, seek]);

  const state = useMemo(() => (replay ? replayState(replay, at) : null), [replay, at]);
  return { status, replay, retry, at, state, playing, toggle, seek, speed, setSpeed };
}

export type Player = ReturnType<typeof useReplay>;

/** Punches of the chosen branch, with the number already recorded. */
export function usePunches(player: Player, branchId: string | null) {
  const { replay, at } = player;
  const punches = useMemo<Punch[]>(
    () => replay?.punches.filter((punch) => !branchId || punch.branchId === branchId) ?? [],
    [replay, branchId],
  );
  return { punches, known: punchesUntil(punches, at) };
}
