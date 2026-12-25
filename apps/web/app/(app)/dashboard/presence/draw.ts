import type { Lane } from './model';
import type { MarkKind, SegmentKind } from './segments';
import { isExcused } from './state';
import { toX, type Span } from './time-axis';

const BAR = 10;
const PLAN = 18;
/** Thin where the person is known not to be there. */
const THICKNESS: Partial<Record<SegmentKind | MarkKind, number>> = {
  exit: 2,
  late: 4,
  early: 4,
};

export interface Palette {
  text: string;
  muted: string;
  line: string;
  strong: string;
  good: string;
  warn: string;
  bad: string;
  info: string;
  panel: string;
  font: string;
}

/** Reads the control-room colours, so that the canvas follows the style sheet. */
export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  const color = (name: string) => style.getPropertyValue(`--ops-${name}`).trim();
  return {
    text: color('text'),
    muted: color('muted'),
    line: color('line'),
    strong: color('line-strong'),
    good: color('good'),
    warn: color('warn'),
    bad: color('bad'),
    info: color('info'),
    panel: color('panel'),
    font: style.fontFamily,
  };
}

export interface Scene {
  view: Span;
  width: number;
  rowHeight: number;
  ratio: number;
  palette: Palette;
  /** Local hours to rule across the rows. */
  ticks: { at: number; midnight: boolean }[];
  /** Words drawn on days without a shift. */
  labels: { leave: string; off: string };
}

/** Diagonal lines at device resolution, so they stay sharp on dense screens. */
function hatch(
  context: CanvasRenderingContext2D,
  color: string,
  gap: number,
  ratio: number,
): CanvasPattern | string {
  const size = Math.round(gap * ratio);
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const pen = tile.getContext('2d');
  if (!pen) return color;
  pen.strokeStyle = color;
  pen.lineWidth = 1.2 * ratio;
  for (const shift of [-size, 0, size]) {
    pen.moveTo(shift, size);
    pen.lineTo(shift + size, 0);
  }
  pen.stroke();
  const pattern = context.createPattern(tile, 'repeat');
  pattern?.setTransform(new DOMMatrix().scale(1 / ratio));
  return pattern ?? color;
}

/** Draws a run of rows. Everything is clipped to the visible time span. */
export function drawLanes(
  context: CanvasRenderingContext2D,
  lanes: Lane[],
  scene: Scene,
): void {
  const { width, rowHeight, ratio, palette, view, ticks } = scene;
  const { good, warn, bad, info, line, strong } = palette;
  const height = lanes.length * rowHeight;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  for (const { at, midnight } of ticks) {
    context.fillStyle = midnight ? strong : line;
    context.fillRect(Math.round(toX(at, view, width)), 0, 1, height);
  }
  const fills: Record<SegmentKind | MarkKind, CanvasPattern | string> = {
    present: good,
    overrun: hatch(context, good, 5, ratio),
    break: hatch(context, info, 4, ratio),
    exit: info,
    unknown: hatch(context, warn, 7, ratio),
    late: warn,
    early: warn,
    missing: hatch(context, bad, 5, ratio),
  };
  lanes.forEach((lane, index) => {
    drawLane(context, lane, index * rowHeight, fills, scene);
  });
}

function drawLane(
  context: CanvasRenderingContext2D,
  lane: Lane,
  top: number,
  fills: Record<SegmentKind | MarkKind, CanvasPattern | string>,
  { view, width, rowHeight, palette, labels }: Scene,
): void {
  const middle = top + rowHeight / 2;
  const box = (start: number, end: number): [number, number] | null => {
    const left = Math.max(-2, toX(start, view, width));
    const right = Math.min(width + 2, toX(end, view, width));
    return right > left ? [left, Math.max(1.5, right - left)] : null;
  };
  context.fillStyle = palette.line;
  context.fillRect(0, top + rowHeight - 1, width, 1);
  for (const shift of lane.row.shifts) {
    const span = box(Date.parse(shift.start), Date.parse(shift.end));
    if (!span || isExcused(shift)) continue;
    context.strokeStyle = palette.strong;
    context.lineWidth = 1;
    context.strokeRect(Math.round(span[0]) + 0.5, Math.round(middle - PLAN / 2) + 0.5, Math.round(span[1]) - 1, PLAN - 1);
  }
  for (const { kind, start, end } of [...lane.marks, ...lane.segments]) {
    const span = box(start, end);
    if (!span) continue;
    const thickness = THICKNESS[kind] ?? BAR;
    context.fillStyle = fills[kind];
    context.fillRect(span[0], middle - thickness / 2, span[1], thickness);
  }
  context.fillStyle = palette.text;
  for (const { occurredAt } of lane.row.events) {
    const x = toX(Date.parse(occurredAt), view, width);
    if (x >= 0 && x <= width) context.fillRect(Math.round(x), middle - PLAN / 2 + 2, 1, PLAN - 4);
  }
  drawAbsenceLabel(context, lane, middle, palette, width, labels);
}

function drawAbsenceLabel(
  context: CanvasRenderingContext2D,
  { row, segments }: Lane,
  middle: number,
  palette: Palette,
  width: number,
  labels: Scene['labels'],
): void {
  const resting = row.shifts.every(isExcused);
  if (!resting || segments.length > 0) return;
  const text = row.onLeave ? labels.leave : labels.off;
  context.font = `500 12px ${palette.font}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const half = context.measureText(text).width / 2 + 10;
  context.fillStyle = palette.strong;
  context.fillRect(0, Math.round(middle), width / 2 - half, 1);
  context.fillRect(width / 2 + half, Math.round(middle), width / 2 - half, 1);
  context.fillStyle = palette.muted;
  context.fillText(text, width / 2, middle);
}
