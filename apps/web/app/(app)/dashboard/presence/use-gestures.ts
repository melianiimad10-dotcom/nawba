'use client';

import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import {
  MINUTE,
  panView,
  revealView,
  toTime,
  zoomView,
  type Span,
} from './time-axis';

/** What the pointer or the keyboard is looking at. */
export interface Cursor {
  at: number;
  row: number | null;
}

interface Options {
  surface: RefObject<HTMLDivElement | null>;
  view: Span;
  bounds: Span;
  width: number;
  /** Height of the curve and the axis above the first row. */
  headHeight: number;
  rowHeight: number;
  rowCount: number;
  now: number;
  cursor: Cursor | null;
  onView: (view: Span) => void;
  onCursor: (cursor: Cursor | null) => void;
  onPin: (row: number) => void;
}

const DRAG_THRESHOLD = 4;
const FINE = 5 * MINUTE;

/** Ctrl + wheel zooms and a sideways wheel moves. A plain wheel scrolls the page. */
function useWheel(options: Options) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const { surface } = options;
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const { view, bounds, width, onView } = latest.current;
      const zooming = event.ctrlKey || event.metaKey;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!zooming && !sideways) return;
      event.preventDefault();
      if (!zooming) return onView(panView(view, event.deltaX / width, bounds));
      const x = event.clientX - element.getBoundingClientRect().left;
      const factor = Math.exp(Math.max(-1, Math.min(1, event.deltaY / 240)));
      onView(zoomView(view, factor, toTime(x, view, width), bounds));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [surface]);
}

function usePointer(options: Options) {
  const drag = useRef<{ x: number; view: Span; moved: boolean } | null>(null);
  const { view, bounds, width, headHeight, rowHeight, rowCount } = options;

  const locate = (event: PointerEvent<HTMLDivElement>): Cursor => {
    const box = event.currentTarget.getBoundingClientRect();
    const row = Math.floor((event.clientY - box.top - headHeight) / rowHeight);
    return {
      at: toTime(event.clientX - box.left, view, width),
      row: row >= 0 && row < rowCount ? row : null,
    };
  };
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0) return;
      drag.current = { x: event.clientX, view, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (start) {
        const distance = event.clientX - start.x;
        start.moved ||= Math.abs(distance) > DRAG_THRESHOLD;
        if (start.moved) options.onView(panView(start.view, -distance / width, bounds));
        if (start.moved) return;
      }
      options.onCursor(locate(event));
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const clicked = drag.current && !drag.current.moved;
      drag.current = null;
      if (!clicked) return;
      const cursor = locate(event);
      options.onCursor(cursor);
      if (cursor.row !== null) options.onPin(cursor.row);
    },
    onPointerCancel() {
      drag.current = null;
    },
    onPointerLeave(event: PointerEvent<HTMLDivElement>) {
      if (!drag.current && event.pointerType === 'mouse') options.onCursor(null);
    },
  };
}

/** Arrows inspect, Shift + arrows move the range, + and − zoom, Enter pins. */
function keyboard(options: Options) {
  const { view, bounds, rowCount, now } = options;
  const cursor = options.cursor ?? { at: clampTo(view, now), row: null };
  const inspect = (at: number, row = cursor.row) => {
    const inside = Math.min(bounds.end, Math.max(bounds.start, at));
    options.onCursor({ at: inside, row });
    options.onView(revealView(view, inside, bounds));
  };
  const step = (sign: number, shift: boolean) =>
    shift
      ? options.onView(panView(view, sign * 0.25, bounds))
      : inspect((Math.round(cursor.at / FINE) + sign) * FINE);
  const toRow = (row: number) =>
    inspect(cursor.at, Math.max(0, Math.min(rowCount - 1, row)));
  const zoom = (factor: number) => options.onView(zoomView(view, factor, cursor.at, bounds));
  const actions: Record<string, (shift: boolean) => void> = {
    ArrowLeft: (shift) => step(-1, shift),
    ArrowRight: (shift) => step(1, shift),
    ArrowUp: () => toRow((cursor.row ?? 0) - 1),
    ArrowDown: () => toRow((cursor.row ?? -1) + 1),
    PageUp: () => inspect(cursor.at - 60 * MINUTE),
    PageDown: () => inspect(cursor.at + 60 * MINUTE),
    Home: () => inspect(view.start),
    End: () => inspect(view.end),
    '+': () => zoom(0.7),
    '=': () => zoom(0.7),
    '-': () => zoom(1 / 0.7),
    Enter: () => cursor.row !== null && options.onPin(cursor.row),
    ' ': () => cursor.row !== null && options.onPin(cursor.row),
    Escape: () => options.onCursor(null),
  };
  return (event: KeyboardEvent<HTMLDivElement>) => {
    const action = actions[event.key];
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    action(event.shiftKey);
  };
}

const clampTo = ({ start, end }: Span, at: number) => Math.min(end, Math.max(start, at));

/** Handlers for the surface that covers the curve and the rows. */
export function useGestures(options: Options) {
  useWheel(options);
  const pointer = usePointer(options);
  return {
    ...pointer,
    onKeyDown: keyboard(options),
    onFocus() {
      const { cursor, view, now, onCursor } = options;
      const byKeyboard = options.surface.current?.matches(':focus-visible');
      if (!cursor && byKeyboard) onCursor({ at: clampTo(view, now), row: null });
    },
    onBlur: () => options.onCursor(null),
  };
}

