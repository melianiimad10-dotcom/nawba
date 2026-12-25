'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { drawLanes, readPalette } from './draw';
import type { Lane } from './model';
import { GROUP_OF, stateAt, TONE_OF, type StateKey } from './state';
import { axisTicks, clockLabel, type Span } from './time-axis';

/** Rows per canvas. Only the canvases near the screen are drawn. */
export const BLOCK = 20;

interface LanesCanvasProps {
  lanes: Lane[];
  view: Span;
  width: number;
  rowHeight: number;
  timeZone: string;
  labels: Record<StateKey, string>;
}

function useNearScreen(element: React.RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!element.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: '300px' },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return near;
}

/** Bars of up to twenty employees. The labels beside them say the same in words. */
export const LanesCanvas = memo(function LanesCanvas({
  lanes,
  view,
  width,
  rowHeight,
  timeZone,
  labels,
}: LanesCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const near = useNearScreen(canvas);
  const height = lanes.length * rowHeight;

  useEffect(() => {
    const target = canvas.current;
    const context = target?.getContext('2d');
    if (!target || !context || !near || width <= 0) return;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const [across, down] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (target.width !== across) target.width = across;
    if (target.height !== down) target.height = down;
    drawLanes(context, lanes, {
      view,
      width,
      rowHeight,
      ratio,
      palette: readPalette(target),
      ticks: axisTicks(view, width, timeZone),
      labels,
    });
  }, [near, lanes, view, width, height, rowHeight, timeZone, labels]);

  return <canvas ref={canvas} style={{ width, height }} aria-hidden="true" />;
});

interface LaneLabelProps {
  id: string;
  name: string;
  state: StateKey;
  word: string;
  time: string;
  pinned: boolean;
  active: boolean;
  fresh: boolean;
  onPin: (id: string) => void;
}

const LaneLabel = memo(function LaneLabel({
  id,
  name,
  state,
  word,
  time,
  pinned,
  active,
  fresh,
  onPin,
}: LaneLabelProps) {
  return (
    <li data-active={active || undefined} data-fresh={fresh || undefined}>
      <button type="button" tabIndex={-1} aria-pressed={pinned} onClick={() => onPin(id)}>
        <bdi>{name}</bdi>
        <span className="ops-status" data-tone={TONE_OF[GROUP_OF[state]]}>
          {word}
          {time ? <bdi className="ops-number">{time}</bdi> : null}
        </span>
      </button>
    </li>
  );
});

interface LaneLabelsProps {
  lanes: Lane[];
  /** Instant described by the labels. */
  at: number;
  now: number;
  timeZone: string;
  words: Record<StateKey, string>;
  pinned: string | null;
  activeRow: number | null;
  fresh: Set<string>;
  onPin: (id: string) => void;
}

/**
 * Name and state of every employee at the inspected instant. The keyboard walks
 * the rows from the plot, so two hundred names are not two hundred tab stops.
 */
export function LaneLabels({
  lanes,
  at,
  now,
  timeZone,
  words,
  pinned,
  activeRow,
  fresh,
  onPin,
}: LaneLabelsProps) {
  return (
    <ol className="presence-names">
      {lanes.map(({ row, segments }, index) => {
        const state = stateAt(row, segments, at, now);
        return (
          <LaneLabel
            key={row.employeeId}
            id={row.employeeId}
            name={row.employeeName}
            state={state.key}
            word={words[state.key]}
            time={state.at === null ? '' : clockLabel(state.at, timeZone)}
            pinned={pinned === row.employeeId}
            active={activeRow === index}
            fresh={fresh.has(row.employeeId)}
            onPin={onPin}
          />
        );
      })}
    </ol>
  );
}
