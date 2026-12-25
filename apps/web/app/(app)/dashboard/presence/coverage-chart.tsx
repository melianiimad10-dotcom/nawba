import { memo } from 'react';
import { stepsWithin, type Step } from './coverage';
import type { Coverage } from './model';
import { axisTicks, toX, type Span } from './time-axis';

export const CURVE_HEIGHT = 58;
const TOP = 8;
/** Half the width of an hour label, kept inside the axis. */
const HALF_LABEL = 17;

interface Frame {
  view: Span;
  width: number;
  peak: number;
}

const toY = (count: number, peak: number) =>
  CURVE_HEIGHT - (count / Math.max(1, peak)) * (CURVE_HEIGHT - TOP);

/** Staircase through the counts, from the left edge to `end`. */
function staircase(steps: Step[], end: number, { view, width, peak }: Frame): string {
  const x = (at: number) => toX(at, view, width).toFixed(1);
  const y = (count: number) => toY(count, peak).toFixed(1);
  const [first, ...rest] = stepsWithin(steps, { start: view.start, end });
  const path = rest.map(({ at, count }) => `H${x(at)}V${y(count)}`).join('');
  return `M${x(view.start)} ${y(first.count)}${path}H${x(end)}`;
}

/** People on site against people planned, on the same time axis as the rows. */
export const CoverageChart = memo(function CoverageChart({
  coverage,
  view,
  width,
  now,
  timeZone,
}: {
  coverage: Coverage;
  view: Span;
  width: number;
  now: number;
  timeZone: string;
}) {
  const frame = { view, width, peak: coverage.peak };
  const known = Math.min(view.end, now);
  const line = known > view.start ? staircase(coverage.onSite, known, frame) : '';
  return (
    <div className="presence-curve" aria-hidden="true">
      <svg width={width} height={CURVE_HEIGHT}>
        <line x1={0} x2={width} y1={TOP + 0.5} y2={TOP + 0.5} />
        {line ? (
          <path
            className="presence-curve-area"
            d={`${line}V${CURVE_HEIGHT}H0Z`}
          />
        ) : null}
        <path className="presence-curve-plan" d={staircase(coverage.planned, view.end, frame)} />
        {line ? <path className="presence-curve-line" d={line} /> : null}
      </svg>
      <span className="presence-curve-peak ops-number">{coverage.peak}</span>
      <div className="presence-axis ops-number">
        {axisTicks(view, width, timeZone).map(({ at, label, midnight }) => (
          <span key={at} data-midnight={midnight || undefined} style={{ left: Math.min(width - HALF_LABEL, Math.max(HALF_LABEL, toX(at, view, width))) }}>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
});
