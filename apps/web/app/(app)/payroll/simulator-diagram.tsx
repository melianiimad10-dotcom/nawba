'use client';

import type { KeyboardEvent } from 'react';
import type { Locale } from '@/lib/i18n/locales';
import { simulatorCopy } from './simulator-copy';
import type { Flow, FlowKey } from './simulator-flow';
import { layoutFlow, spreadLabels, type Box } from './simulator-layout';
import type { FlowText } from './simulator-text';

const HEIGHT = 330;
const NODE = 8;
/** Room for two lines of text beside a node. */
const LABEL = 40;
const LINE = 15;

interface DiagramProps {
  /** Shapes, possibly on their way to the new amounts. */
  flow: Flow;
  width: number;
  locale: Locale;
  active: FlowKey | null;
  pinned: FlowKey | null;
  describe: (key: FlowKey) => FlowText;
  onHover: (key: FlowKey | null) => void;
  onPin: (key: FlowKey) => void;
}

const family = (key: FlowKey) => (key.startsWith('slice') ? 'slice' : key);

/** Flow diagram from the gross salary, or the employer's cost, to each recipient. */
export function PayDiagram(props: DiagramProps) {
  const { flow, width, locale, active, describe, onHover } = props;
  const compact = width < 620;
  const margin = compact ? 132 : 222;
  const { boxes, bands } = layoutFlow(flow, {
    width: Math.max(80, width - margin),
    height: HEIGHT,
    gap: compact ? 8 : 12,
    node: NODE,
  });
  const ends = boxes.filter(({ last }) => last);
  const centres = spreadLabels(ends.map(({ y, height }) => y + height / 2), LABEL, HEIGHT);
  const rtl = locale === 'ar';
  const place = (x: number) => (rtl ? width - x : x);
  const linked = (key: FlowKey, from: FlowKey) => active === null || active === key || active === from;
  return (
    <svg
      className="pay-flow"
      width={width}
      height={HEIGHT}
      role="group"
      aria-label={simulatorCopy[locale].diagram}
      onPointerLeave={() => onHover(null)}
    >
      <g transform={rtl ? `translate(${width} 0) scale(-1 1)` : undefined}>
        {bands.map(({ key, from, path }) => (
          <path
            key={`${from}-${key}`}
            className="pay-flow-band"
            data-part={family(key)}
            data-dim={!linked(key, from) || undefined}
            d={path}
            onPointerEnter={() => onHover(key)}
            onClick={() => props.onPin(key)}
          />
        ))}
      </g>
      {boxes.map((box) => {
        const end = ends.indexOf(box);
        return (
          <FlowPart
            key={box.key}
            {...{ box, place, compact }}
            centre={end < 0 ? null : centres[end]}
            text={describe(box.key)}
            dim={active !== null && active !== box.key && !bands.some(({ key, from }) => (key === active && from === box.key) || (from === active && key === box.key))}
            pinned={props.pinned === box.key}
            onHover={onHover}
            onPin={props.onPin}
          />
        );
      })}
    </svg>
  );
}

interface FlowPartProps {
  box: Box;
  place: (x: number) => number;
  compact: boolean;
  /** Height of the label for a recipient; null for a step on the way. */
  centre: number | null;
  text: FlowText;
  dim: boolean;
  pinned: boolean;
  onHover: (key: FlowKey | null) => void;
  onPin: (key: FlowKey) => void;
}

function FlowPart({ box, place, compact, centre, text, dim, pinned, onHover, onPin }: FlowPartProps) {
  const { key, x, y, height } = box;
  const [left, right] = [place(x), place(x + NODE)].sort((a, b) => a - b);
  const size = Math.max(1, height);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onPin(key);
  };
  return (
    <g
      className="pay-flow-part"
      data-part={family(key)}
      data-dim={dim || undefined}
      role="button"
      tabIndex={0}
      aria-pressed={pinned}
      aria-label={[text.name, text.amount, text.share, text.formula].filter(Boolean).join(', ')}
      onPointerEnter={() => onHover(key)}
      onFocus={() => onHover(key)}
      onBlur={() => onHover(null)}
      onClick={() => onPin(key)}
      onKeyDown={onKeyDown}
    >
      {/* Wider than the mark, so that thin parts can be pointed at. */}
      <rect className="pay-flow-target" x={left - 6} y={y + height / 2 - Math.max(12, size / 2)} width={right - left + 12} height={Math.max(24, size)} />
      <rect className="pay-flow-node" x={left} y={y} width={right - left} height={size} />
      {centre === null ? (
        <StepLabel {...{ box, text, compact }} x={place(x + NODE + 8)} />
      ) : (
        <EndLabel x={place(x + NODE + 14)} edge={place(x + NODE + 2)} mark={y + height / 2} centre={centre} text={text} compact={compact} />
      )}
    </g>
  );
}

/** Written on the band itself, when the band is thick enough. */
function StepLabel({ box, text, compact, x }: { box: Box; text: FlowText; compact: boolean; x: number }) {
  const middle = box.y + box.height / 2;
  if (compact || box.height < LINE) return null;
  if (box.height < LINE * 3.4)
    return (
      <text x={x} y={middle + 4}>
        <tspan className="pay-flow-value">{`${text.short} · ${text.amount}`}</tspan>
      </text>
    );
  return (
    <text x={x} y={middle - 10}>
      <tspan className="pay-flow-name">{text.short}</tspan>
      <tspan className="pay-flow-value" x={x} dy={17}>{text.amount}</tspan>
      <tspan className="pay-flow-name" x={x} dy={16}>{text.share}</tspan>
    </text>
  );
}

function EndLabel({ x, edge, mark, centre, text, compact }: {
  x: number;
  edge: number;
  mark: number;
  centre: number;
  text: FlowText;
  compact: boolean;
}) {
  return (
    <>
      <path className="pay-flow-leader" d={`M${edge} ${mark}L${(edge + x) / 2} ${centre}H${x}`} />
      <text x={x + (x > edge ? 4 : -4)} y={centre - 3}>
        <tspan className="pay-flow-name">{`${compact ? text.short : text.name} · ${text.percent}`}</tspan>
        <tspan className="pay-flow-value" x={x + (x > edge ? 4 : -4)} dy={16}>{text.amount}</tspan>
      </text>
    </>
  );
}
