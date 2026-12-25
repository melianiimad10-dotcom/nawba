'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { presenceCopy } from './copy';
import { countAt } from './coverage';
import { CoverageChart, CURVE_HEIGHT } from './coverage-chart';
import type { Coverage, Lane } from './model';
import { BLOCK, LaneLabels, LanesCanvas } from './row-block';
import { stateAt } from './state';
import { clockLabel, MINUTE, toX, type Span } from './time-axis';
import { useGestures, type Cursor } from './use-gestures';

const AXIS_HEIGHT = 24;
const HEAD_HEIGHT = CURVE_HEIGHT + AXIS_HEIGHT;
const NARROW = 620;
const CHIP_WIDTH = 46;

/** Measures the time column, and whether names need two lines. */
export function usePlotSize() {
  const column = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, narrow: false });
  useEffect(() => {
    const element = column.current;
    const frame = element?.closest('.presence-scroll');
    if (!element || !frame) return;
    const measure = () =>
      setSize({
        width: element.clientWidth,
        narrow: frame.clientWidth < NARROW,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { column, ...size };
}

interface PlotProps {
  lanes: Lane[];
  coverage: Coverage;
  view: Span;
  bounds: Span;
  now: number;
  /** Name of the last known instant; null on a past day. */
  nowLabel: string | null;
  timeZone: string;
  locale: Locale;
  pinned: string | null;
  fresh: Set<string>;
  size: ReturnType<typeof usePlotSize>;
  onView: (view: Span) => void;
  onPin: (employeeId: string) => void;
}

/** Curve, axis and rows on one time scale, under one inspecting line. */
export function PresencePlot(props: PlotProps) {
  const { lanes, coverage, view, now, timeZone, locale, size } = props;
  const t = presenceCopy[locale];
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const { width, narrow } = size;
  const rowHeight = narrow ? 48 : 32;
  const at = cursor?.at ?? now;
  const blocks = useMemo(
    () =>
      Array.from({ length: Math.ceil(lanes.length / BLOCK) }, (_, index) =>
        lanes.slice(index * BLOCK, (index + 1) * BLOCK),
      ),
    [lanes],
  );
  const time = clockLabel(at, timeZone);
  const summary = interpolate(t.onSiteOfPlanned, {
    // Open bars end at `now`, which is therefore read just before.
    onSite: at > now ? '—' : countAt(coverage.onSite, Math.min(at, now - 1)),
    planned: countAt(coverage.planned, at),
  });
  const sizes = { '--row': `${rowHeight}px`, '--head': `${HEAD_HEIGHT}px` };
  return (
    <div className="presence-scroll">
      <div className="presence-plot" style={sizes as CSSProperties}>
        <div className="presence-head">
          <p className="presence-readout">
            {cursor ? null : <span>{props.nowLabel}</span>}
            {cursor || props.nowLabel ? (
              <>
                <strong className="ops-number">{time}</strong>
                <span>{summary}</span>
              </>
            ) : null}
          </p>
          <CoverageChart {...{ coverage, view, width, now, timeZone }} />
        </div>
        {/* Before the names, so that one press of Tab reaches every row. */}
        <PlotSurface
          {...props}
          {...{ cursor, rowHeight }}
          onCursor={setCursor}
          spoken={spoken(lanes, cursor, now, `${time}, ${summary}`, t.states)}
        />
        <LaneLabels
          {...{ lanes, at, now, timeZone }}
          words={t.states}
          pinned={props.pinned}
          activeRow={cursor?.row ?? null}
          fresh={props.fresh}
          onPin={props.onPin}
        />
        <div className="presence-lanes" ref={size.column}>
          {blocks.map((block, index) => (
            <LanesCanvas
              key={index}
              lanes={block}
              labels={t.states}
              {...{ view, width, rowHeight, timeZone }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface SurfaceProps extends PlotProps {
  cursor: Cursor | null;
  rowHeight: number;
  spoken: string;
  onCursor: (cursor: Cursor | null) => void;
}

/** Transparent layer that receives the pointer and the keyboard. */
function PlotSurface(props: SurfaceProps) {
  const { lanes, view, bounds, now, timeZone, cursor, rowHeight } = props;
  const surface = useRef<HTMLDivElement>(null);
  const { width } = props.size;
  const gestures = useGestures({
    ...{ surface, view, bounds, width, rowHeight, now, cursor },
    headHeight: HEAD_HEIGHT,
    rowCount: lanes.length,
    onView: props.onView,
    onCursor: props.onCursor,
    onPin: (row) => {
      const lane = lanes[row];
      if (lane) props.onPin(lane.row.employeeId);
    },
  });
  useRowInView(surface, cursor?.row ?? null, rowHeight);
  const line = (at: number) => ({
    x: toX(at, view, width),
    time: clockLabel(at, timeZone),
    width,
  });
  return (
    <div
      ref={surface}
      className="presence-surface"
      role="slider"
      tabIndex={0}
      aria-label={presenceCopy[props.locale].chart}
      aria-describedby="presence-help"
      aria-valuemin={0}
      aria-valuemax={Math.round((bounds.end - bounds.start) / MINUTE)}
      aria-valuenow={Math.round(((cursor?.at ?? now) - bounds.start) / MINUTE)}
      aria-valuetext={props.spoken}
      {...gestures}
    >
      {cursor && cursor.row !== null ? (
        <i
          className="presence-row-band"
          style={{ top: HEAD_HEIGHT + cursor.row * rowHeight }}
        />
      ) : null}
      {props.nowLabel ? <TimeLine kind="now" {...line(now)} /> : null}
      {cursor ? <TimeLine kind="cursor" {...line(cursor.at)} /> : null}
    </div>
  );
}

function spoken(
  lanes: Lane[],
  cursor: Cursor | null,
  now: number,
  summary: string,
  words: Record<string, string>,
): string {
  const lane = cursor && cursor.row !== null ? lanes[cursor.row] : undefined;
  if (!cursor || !lane) return summary;
  const state = stateAt(lane.row, lane.segments, cursor.at, now);
  return `${lane.row.employeeName}: ${words[state.key]}. ${summary}`;
}

function TimeLine({
  kind,
  x,
  width,
  time,
}: {
  kind: 'now' | 'cursor';
  x: number;
  width: number;
  time: string;
}) {
  if (x < 0 || x > width) return null;
  const left = Math.min(width - CHIP_WIDTH, Math.max(0, x - CHIP_WIDTH / 2));
  return (
    <>
      <i className="presence-line" data-kind={kind} style={{ left: x }} />
      <b
        className="presence-chip ops-number"
        data-kind={kind}
        style={{ width: CHIP_WIDTH, top: CURVE_HEIGHT + 2, transform: `translateX(${left}px)` }}
      >
        {time}
      </b>
    </>
  );
}

/** Scrolls the list when the keyboard moves to a row outside it. */
function useRowInView(
  surface: React.RefObject<HTMLDivElement | null>,
  row: number | null,
  rowHeight: number,
) {
  useEffect(() => {
    const element = surface.current;
    const frame = element?.closest('.presence-scroll');
    if (row === null || !frame || !element?.matches(':focus-visible')) return;
    const top = row * rowHeight;
    const visible = frame.clientHeight - HEAD_HEIGHT;
    if (top < frame.scrollTop) frame.scrollTop = top;
    else if (top + rowHeight > frame.scrollTop + visible)
      frame.scrollTop = top + rowHeight - visible;
  }, [surface, row, rowHeight]);
}
