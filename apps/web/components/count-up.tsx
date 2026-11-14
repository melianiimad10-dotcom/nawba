'use client';

import { useEffect, useRef, useState } from 'react';

type CountFormat = 'integer' | 'duration';

function formatValue(
  value: number,
  format: CountFormat,
  hourShort: string,
  minuteShort: string,
): string {
  if (format === 'duration') {
    const minutes = Math.max(0, Math.round(value));
    return `${Math.floor(minutes / 60)}${hourShort} ${
      minutes % 60
    }${minuteShort}`;
  }

  return String(Math.round(value));
}

export function CountUp({
  value,
  format = 'integer',
  hourShort = 'h',
  minuteShort = 'min',
}: {
  value: number;
  format?: CountFormat;
  hourShort?: string;
  minuteShort?: string;
}) {
  const [display, setDisplay] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    const finalLabel = formatValue(
      value,
      format,
      hourShort,
      minuteShort,
    );

    if (started.current) {
      setDisplay(value);
      return;
    }

    started.current = true;

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(value);
      return;
    }

    setDisplay(0);
    let frame = 0;
    const startedAt = performance.now();
    const duration = 650;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));

      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [value, format, hourShort, minuteShort]);

  const finalLabel = formatValue(
    value,
    format,
    hourShort,
    minuteShort,
  );
  const displayLabel = formatValue(
    display,
    format,
    hourShort,
    minuteShort,
  );

  return (
    <span className="count-up">
      <span className="sr-only">{finalLabel}</span>
      <span aria-hidden="true">{displayLabel}</span>
    </span>
  );
}
