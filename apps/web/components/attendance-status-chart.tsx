'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties } from 'react';

export type StatusChartTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral';

export interface StatusChartItem {
  label: string;
  value: number;
  tone: StatusChartTone;
}

const EASE: [number, number, number, number] = [
  0.22, 0.61, 0.36, 1,
];

export function AttendanceStatusChart({
  items,
  title,
}: {
  items: StatusChartItem[];
  title: string;
}) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(...items.map((item) => item.value), 0);
  const ariaLabel = `${title}: ${items
    .map((item) => `${item.label} ${item.value}`)
    .join(', ')}`;

  return (
    <figure
      className="bar-chart"
      role="img"
      aria-label={ariaLabel}
    >
      <figcaption className="sr-only">{ariaLabel}</figcaption>
      {items.map((item, index) => {
        const height =
          max > 0
            ? Math.max(3, Math.round((item.value / max) * 100))
            : 0;

        return (
          <div className="bar-item" key={item.label}>
            <span className="bar-value">{item.value}</span>
            <div className="bar-track">
              <motion.span
                className="bar-fill"
                style={
                  {
                    '--bar-height': `${height}%`,
                    '--bar-color': `var(--${item.tone})`,
                  } as CSSProperties
                }
                initial={reduceMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{
                  duration: 0.52,
                  ease: EASE,
                  delay: reduceMotion
                    ? 0
                    : 0.08 + index * 0.055,
                }}
              />
            </div>
            <span className="bar-label">{item.label}</span>
          </div>
        );
      })}
    </figure>
  );
}
