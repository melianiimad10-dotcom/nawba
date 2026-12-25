'use client';

import { memo, useMemo } from 'react';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { simulatorCopy } from './simulator-copy';
import { deductionRate, simulate, type FlowMode } from './simulator-flow';
import { simulatorNumbers } from './simulator-text';

const HEIGHT = 112;
const TOP = 10;
const POINTS = 160;
/** Half the slider's handle: the curve and the slider share one axis. */
export const HANDLE = 11;

interface CurveProps {
  gross: number;
  low: number;
  high: number;
  month: string;
  mode: FlowMode;
  width: number;
  locale: Locale;
}

/** Share deducted for every salary, above the slider that chooses one. */
export const DeductionCurve = memo(function DeductionCurve({
  gross,
  low,
  high,
  month,
  mode,
  width,
  locale,
}: CurveProps) {
  const t = simulatorCopy[locale];
  const numbers = simulatorNumbers(locale);
  const rates = useMemo(
    () =>
      Array.from({ length: POINTS + 1 }, (_, index) => {
        const salary = Math.round(low + ((high - low) * index) / POINTS);
        return { salary, rate: deductionRate(simulate(salary, month), mode) };
      }),
    [low, high, month, mode],
  );
  const current = deductionRate(simulate(gross, month), mode);
  const top = Math.ceil(Math.max(...rates.map(({ rate }) => rate)) * 10) / 10;
  const x = (salary: number) => {
    const inside = HANDLE + ((salary - low) / (high - low)) * (width - 2 * HANDLE);
    return locale === 'ar' ? width - inside : inside;
  };
  const y = (rate: number) => HEIGHT - 1 - (rate / top) * (HEIGHT - TOP - 1);
  const path = rates
    .map(({ salary, rate }, index) => `${index ? 'L' : 'M'}${x(salary).toFixed(1)} ${y(rate).toFixed(1)}`)
    .join('');
  const ticks = Array.from({ length: Math.round(top * 10) + 1 }, (_, index) => index / 10);
  return (
    <figure className="pay-curve">
      <figcaption>
        {t.curve[mode]}
        <strong>
          <bdi>{interpolate(t.point, { percent: numbers.percent(current), amount: numbers.amount(gross) })}</bdi>
        </strong>
      </figcaption>
      <svg width={width} height={HEIGHT} aria-hidden="true">
        {ticks.map((rate) => (
          <g key={rate}>
            <line x1={0} x2={width} y1={y(rate)} y2={y(rate)} />
            {rate > 0 && (rate * 10) % 2 === 0 ? (
              <text x={locale === 'ar' ? width : 0} y={y(rate) - 4}>{`${rate * 100} %`}</text>
            ) : null}
          </g>
        ))}
        <path className="pay-curve-line" d={path} />
        <path className="pay-curve-stem" d={`M${x(gross)} ${y(current)}V${HEIGHT}`} />
        <circle cx={x(gross)} cy={y(current)} r={5} />
      </svg>
    </figure>
  );
});
