export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
/** Closest zoom. Below this, punches recorded to the second say nothing more. */
export const MIN_SPAN = 20 * MINUTE;

/** A half-open interval of instants, in epoch milliseconds. */
export interface Span {
  start: number;
  end: number;
}

export interface Tick {
  at: number;
  label: string;
  /** Local midnight, drawn stronger. */
  midnight: boolean;
}

const STEPS = [5, 15, 30, 60, 120, 180, 240, 360, 720];
/** Every zone in use is offset from UTC by a multiple of 15 minutes. */
const GRID = 15;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** Local wall time as HH:MM, with Latin digits in every language. */
export function clockLabel(at: number, timeZone: string): string {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter.format(at);
}

const minuteOfDay = (label: string) =>
  Number(label.slice(0, 2)) * 60 + Number(label.slice(3, 5));

/** Keeps a view inside its bounds without changing its length, when it fits. */
export function clampView(view: Span, bounds: Span): Span {
  const room = bounds.end - bounds.start;
  const length = Math.min(room, Math.max(MIN_SPAN, view.end - view.start));
  const start = Math.min(
    bounds.end - length,
    Math.max(bounds.start, view.start),
  );
  return { start, end: start + length };
}

/** Moves the view by a share of its own length. */
export function panView(view: Span, share: number, bounds: Span): Span {
  const shift = (view.end - view.start) * share;
  return clampView({ start: view.start + shift, end: view.end + shift }, bounds);
}

/** Zooms around an instant, which keeps its place on screen. */
export function zoomView(
  view: Span,
  factor: number,
  anchor: number,
  bounds: Span,
): Span {
  const length = view.end - view.start;
  const next = Math.min(
    bounds.end - bounds.start,
    Math.max(MIN_SPAN, length * factor),
  );
  const start = anchor - ((anchor - view.start) / length) * next;
  return clampView({ start, end: start + next }, bounds);
}

/** Slides the view just enough to show an instant. */
export function revealView(view: Span, at: number, bounds: Span): Span {
  const margin = (view.end - view.start) * 0.05;
  if (at < view.start + margin)
    return clampView({ start: at - margin, end: view.end + at - margin - view.start }, bounds);
  if (at > view.end - margin)
    return clampView({ start: view.start + at + margin - view.end, end: at + margin }, bounds);
  return view;
}

export const toX = (at: number, view: Span, width: number) =>
  ((at - view.start) / (view.end - view.start)) * width;

export const toTime = (x: number, view: Span, width: number) =>
  view.start + (x / width) * (view.end - view.start);

/**
 * Round local hours inside the view. They are found by reading the local clock,
 * so a day of 23 or 25 hours shows the hour that is missing or repeated.
 */
export function axisTicks(
  view: Span,
  width: number,
  timeZone: string,
  minGap = 58,
): Tick[] {
  const minutes = (view.end - view.start) / MINUTE;
  const step =
    STEPS.find((value) => (value / minutes) * width >= minGap) ?? 1440;
  const grid = Math.min(step, GRID) * MINUTE;
  const ticks: Tick[] = [];
  for (let at = Math.ceil(view.start / grid) * grid; at <= view.end; at += grid) {
    const label = clockLabel(at, timeZone);
    const minute = minuteOfDay(label);
    if (minute % step === 0) ticks.push({ at, label, midnight: minute === 0 });
  }
  return ticks;
}
