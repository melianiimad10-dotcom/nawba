'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties } from 'react';

export interface HoursTrendPoint {
  label: string;
  minutes: number;
}

const EASE: [number, number, number, number] = [0.22, 0.61, 0.36, 1];
const CHART_DIMS = { width: 640, height: 220, padX: 42, padTop: 20, padBottom: 38 };

function axisLabel(
  minutes: number,
  hourShort: string,
  minuteShort: string,
): string {
  if (minutes >= 60) {
    return `${Math.round(minutes / 60)}${hourShort}`;
  }
  return `${Math.round(minutes)}${minuteShort}`;
}

function buildTrendGeometry(points: HoursTrendPoint[]) {
  const { width, height, padX, padTop, padBottom } = CHART_DIMS;
  const max = Math.max(60, ...points.map((p) => p.minutes));
  const step = points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0;
  const coordinates = points.map((point, index) => ({
    x: padX + index * step,
    y: height - padBottom - (point.minutes / max) * (height - padTop - padBottom),
  }));
  const linePath = coordinates
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];
  const areaPath = `${linePath} L${last.x.toFixed(1)} ${height - padBottom} L${first.x.toFixed(1)} ${height - padBottom} Z`;
  return { max, coordinates, linePath, areaPath };
}

function TrendGridLines({
  max,
  hourShort,
  minuteShort,
}: {
  max: number;
  hourShort: string;
  minuteShort: string;
}) {
  const { width, height, padX, padTop, padBottom } = CHART_DIMS;
  return (
    <>
      {[0, 0.5, 1].map((ratio) => {
        const y = padTop + (1 - ratio) * (height - padTop - padBottom);
        const value = Math.round((max * ratio) / 60) * 60;
        return (
          <g key={ratio}>
            <line
              className="chart-gridline"
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
            />
            <text className="chart-axis-label" x={4} y={y + 4}>
              {axisLabel(value, hourShort, minuteShort)}
            </text>
          </g>
        );
      })}
    </>
  );
}

function TrendDataPoints({
  points,
  coordinates,
  reduceMotion,
}: {
  points: HoursTrendPoint[];
  coordinates: Array<{ x: number; y: number }>;
  reduceMotion: boolean | null;
}) {
  return (
    <>
      {coordinates.map((point, index) => (
        <g key={points[index].label}>
          <motion.circle
            className="wos-line-point"
            cx={point.x}
            cy={point.y}
            r={3.5}
            style={
              {
                transformBox: 'fill-box',
                transformOrigin: 'center',
              } as CSSProperties
            }
            initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              duration: 0.3,
              ease: 'easeOut',
              delay: reduceMotion ? 0 : 0.72 + index * 0.07,
            }}
          >
            <title>{`${points[index].label}: ${points[index].minutes} min`}</title>
          </motion.circle>
          <text
            className="chart-axis-label"
            x={point.x}
            y={CHART_DIMS.height - 14}
            textAnchor="middle"
          >
            {points[index].label}
          </text>
        </g>
      ))}
    </>
  );
}

/** Animated 7-day worked-hours SVG line and area chart. */
export function HoursTrendChart({
  points,
  title,
  emptyLabel,
  hourShort = 'h',
  minuteShort = 'min',
}: {
  points: HoursTrendPoint[];
  title: string;
  emptyLabel: string;
  hourShort?: string;
  minuteShort?: string;
}) {
  const reduceMotion = useReducedMotion();
  if (points.length === 0) {
    return <p className="muted">{emptyLabel}</p>;
  }

  const { max, coordinates, linePath, areaPath } = buildTrendGeometry(points);
  const ariaLabel = `${title}: ${points
    .map((point) => `${point.label} ${point.minutes} min`)
    .join(', ')}`;

  return (
    <div className="line-chart-wrap">
      <svg
        className="line-chart"
        viewBox={`0 0 ${CHART_DIMS.width} ${CHART_DIMS.height}`}
        role="img"
        aria-label={ariaLabel}
      >
        <title>{title}</title>
        <defs>
          <linearGradient id="wos-hours-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--wos-chart-1)" stopOpacity={0.24} />
            <stop offset="100%" stopColor="var(--wos-chart-1)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <TrendGridLines max={max} hourShort={hourShort} minuteShort={minuteShort} />
        <motion.path
          className="wos-line-area"
          d={areaPath}
          fill="url(#wos-hours-fill)"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: 0.6,
            ease: 'easeOut',
            delay: reduceMotion ? 0 : 0.55,
          }}
        />
        <motion.path
          className="wos-line-path"
          d={linePath}
          initial={reduceMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{
            duration: 0.9,
            ease: EASE,
            delay: reduceMotion ? 0 : 0.12,
          }}
        />
        <TrendDataPoints
          points={points}
          coordinates={coordinates}
          reduceMotion={reduceMotion}
        />
      </svg>
    </div>
  );
}
