'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { IconChip } from '@/components/ui/icon-chip';
import { CountUp } from './count-up';

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

const EASE: [number, number, number, number] = [
  0.22, 0.61, 0.36, 1,
];

const cardVariants = {
  hidden: { opacity: 0, y: 16, scale: 0.99 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.45,
      ease: EASE,
      delay: index * 0.07,
    },
  }),
};

export function KpiCard({
  label,
  value,
  hint,
  tone,
  numericValue,
  format = 'integer',
  hourShort = 'h',
  minuteShort = 'min',
  index = 0,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  tone: Tone;
  numericValue?: number;
  format?: 'integer' | 'duration';
  hourShort?: string;
  minuteShort?: string;
  index?: number;
  icon?: ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.article
      className={`kpi kpi-${tone}`}
      tabIndex={-1}
      custom={index}
      variants={cardVariants}
      initial={reduceMotion ? false : 'hidden'}
      animate="visible"
      whileHover={
        reduceMotion
          ? undefined
          : {
              y: -3,
              transition: {
                duration: 0.18,
                ease: 'easeOut',
                delay: 0,
              },
            }
      }
      whileTap={
        reduceMotion
          ? undefined
          : {
              scale: 0.995,
              transition: {
                duration: 0.12,
                ease: 'easeOut',
                delay: 0,
              },
            }
      }
    >
      <div className="kpi-top">
        <div>
          <p className="kpi-label">{label}</p>
          <p className="kpi-value">
            {numericValue !== undefined ? (
              <CountUp
                value={numericValue}
                format={format}
                hourShort={hourShort}
                minuteShort={minuteShort}
              />
            ) : (
              value
            )}
          </p>
        </div>
        {icon ? (
          <IconChip tone={tone === 'neutral' ? 'brand' : tone}>
            {icon}
          </IconChip>
        ) : null}
      </div>
      <p className="kpi-hint">{hint}</p>
    </motion.article>
  );
}
