'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { clockLabel, MINUTE } from '@/app/(app)/dashboard/presence/time-axis';
import { interpolate } from '@/lib/i18n/interpolate';
import { keyTarget, shiftDate } from '@/lib/replay-view';
import type { ReplayCopy } from './replay-copy';
import { ReplayCurve, ReplayLegend } from './replay-curve';
import { SPEEDS, type Player } from './use-replay';

interface BarProps {
  player: Player;
  date: string;
  today: string;
  onDate(date: string): void;
  copy: ReplayCopy;
  timeZone: string;
}

/** Keys work anywhere on the page, except where they already mean something. */
function useKeys({ playable, toggle, seek, at, span }: {
  playable: boolean;
  toggle(): void;
  seek(at: number): void;
  at: number;
  span: { start: number; end: number } | null;
}) {
  const latest = useRef({ toggle, seek, at, span });
  useEffect(() => {
    latest.current = { toggle, seek, at, span };
  });
  useEffect(() => {
    if (!playable) return;
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
      if (!(target instanceof Element)) return;
      const button = target.closest('button, a');
      if (target !== document.body && !button && !target.closest('[role="slider"]')) return;
      const { current } = latest;
      if (event.key === ' ') {
        if (button) return;
        if (!event.repeat) current.toggle();
      } else {
        const to = current.span && keyTarget(event.key, event.shiftKey, current.at, current.span);
        if (to === null) return;
        current.seek(to);
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playable]);
}

/** Day picker, transport and time bar of a replayed day. */
export function ReplayBar({ player, date, today, onDate, copy, timeZone }: BarProps) {
  const { status, replay, retry, at, playing, toggle, seek, speed, setSpeed } = player;
  const playable = replay?.active === true;
  useKeys({ playable, toggle, seek, at, span: replay?.span ?? null });
  let message = '';
  if (status !== 'ready') message = copy[status];
  else if (!playable) message = copy.empty;
  else if (replay.punches.length === 0) message = copy.noPunch;
  return (
    <section className="ops-panel replay-bar" aria-label={copy.region}>
      <div className="replay-controls">
        <DayPicker {...{ date, today, onDate, copy }} />
        <button
          type="button"
          className="ops-button replay-play"
          data-primary=""
          onClick={toggle}
          disabled={!playable}
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? copy.pause : copy.play}
        </button>
        <div className="replay-speeds" role="group" aria-label={copy.speed} dir="ltr">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              className="ops-button ops-number"
              aria-pressed={value === speed}
              onClick={() => setSpeed(value)}
            >
              {value}×
            </button>
          ))}
        </div>
        {playable ? <ReplayLegend replay={replay} copy={copy} /> : null}
      </div>
      <p className="replay-message" role="status" data-tone={status === 'error' || status === 'session' ? 'bad' : undefined}>
        {message}
        {status === 'error' ? (
          <button type="button" className="ops-button" onClick={retry}>
            {copy.retry}
          </button>
        ) : null}
      </p>
      {replay?.truncated ? (
        <p className="replay-message" data-tone="bad">
          {copy.truncated}
        </p>
      ) : null}
      {playable ? <TimeBar {...{ player, copy, timeZone }} /> : null}
    </section>
  );
}

function DayPicker({ date, today, onDate, copy }: Pick<BarProps, 'date' | 'today' | 'onDate' | 'copy'>) {
  return (
    <div className="replay-day" dir="ltr">
      <button
        type="button"
        className="ops-button"
        aria-label={copy.previous}
        title={copy.previous}
        onClick={() => onDate(shiftDate(date, -1))}
      >
        <ChevronLeft size={16} aria-hidden />
      </button>
      <input
        type="date"
        aria-label={copy.day}
        value={date}
        max={today}
        required
        onChange={({ target }) => {
          // An unfinished or future date is left in the field, not loaded.
          if (target.validity.valid && target.value) onDate(target.value);
        }}
      />
      <button
        type="button"
        className="ops-button"
        aria-label={copy.next}
        title={copy.next}
        disabled={date >= today}
        onClick={() => onDate(shiftDate(date, 1))}
      >
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>
  );
}

/** The day from left to right, in every language, with a needle to drag. */
function TimeBar({ player, copy, timeZone }: Pick<BarProps, 'player' | 'copy' | 'timeZone'>) {
  const { replay, at, seek, state } = player;
  if (!replay || !state) return null;
  const { start, end } = replay.span;
  const share = `${((at - start) / (end - start)) * 100}%`;
  const seekTo = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) seek(start + ((event.clientX - box.left) / box.width) * (end - start));
  };
  return (
    <div
      className="replay-time"
      dir="ltr"
      role="slider"
      tabIndex={0}
      aria-label={copy.time}
      aria-description={copy.keys}
      title={copy.keys}
      aria-valuemin={0}
      aria-valuemax={Math.round((end - start) / MINUTE)}
      aria-valuenow={Math.round((at - start) / MINUTE)}
      aria-valuetext={interpolate(copy.timeText, {
        time: clockLabel(at, timeZone),
        count: state.total.onSite,
      })}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seekTo(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seekTo(event);
      }}
    >
      <ReplayCurve {...{ replay, timeZone, copy }} />
      <div className="replay-ahead" style={{ left: share }} />
      <div className="replay-needle" style={{ left: share }} />
    </div>
  );
}
