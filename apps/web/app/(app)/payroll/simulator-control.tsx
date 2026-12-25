'use client';

import { useState, type CSSProperties } from 'react';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { simulatorCopy } from './simulator-copy';
import type { FlowMode } from './simulator-flow';
import { simulatorNumbers } from './simulator-text';

const STEP = 50_000;

interface AmountProps {
  gross: number;
  low: number;
  high: number;
  locale: Locale;
  onGross: (gross: number) => void;
}

/** Exact salary in dinars. An amount outside the range is corrected on leaving. */
export function SalaryField({ gross, low, high, locale, onGross }: AmountProps) {
  const t = simulatorCopy[locale];
  const { amount } = simulatorNumbers(locale);
  const [draft, setDraft] = useState<string | null>(null);
  const read = (text: string) => Math.round(Number(text) * 100);
  const valid = (centimes: number) => centimes >= low && centimes <= high;
  return (
    <label className="pay-salary">
      {t.salary}
      <span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min={low / 100}
          max={high / 100}
          value={draft ?? gross / 100}
          aria-describedby="pay-salary-range"
          onChange={({ target }) => {
            setDraft(target.value);
            if (valid(read(target.value))) onGross(read(target.value));
          }}
          onBlur={() => {
            if (draft) onGross(Math.min(high, Math.max(low, read(draft))));
            setDraft(null);
          }}
        />
        {t.unit}
      </span>
      <small id="pay-salary-range">
        {interpolate(t.range, { low: amount(low), high: amount(high) })}
      </small>
    </label>
  );
}

/** Slider aligned with the curve above it. */
export function SalarySlider({ gross, low, high, locale, onGross }: AmountProps) {
  const t = simulatorCopy[locale];
  const filled = { '--filled': `${((gross - low) / (high - low)) * 100}%` } as CSSProperties;
  return (
    <input
      className="pay-slider"
      type="range"
      min={low}
      max={high}
      step={STEP}
      value={gross}
      style={filled}
      aria-label={t.salary}
      aria-valuetext={`${simulatorNumbers(locale).amount(gross)} ${t.unit}`}
      onChange={({ target }) => onGross(Number(target.value))}
    />
  );
}

/** Reads the same salary from the employee's side or the employer's. */
export function ModeSwitch({
  mode,
  locale,
  onMode,
}: {
  mode: FlowMode;
  locale: Locale;
  onMode: (mode: FlowMode) => void;
}) {
  const t = simulatorCopy[locale];
  return (
    <div className="pay-mode" role="group" aria-label={t.view}>
      {(['employee', 'employer'] as const).map((key) => (
        <button key={key} type="button" aria-pressed={mode === key} onClick={() => onMode(key)}>
          {t.modes[key]}
        </button>
      ))}
    </div>
  );
}
