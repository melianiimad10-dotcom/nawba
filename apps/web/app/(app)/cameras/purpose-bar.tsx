'use client';

import { useEffect, useState } from 'react';
import { CAMERA_PURPOSES, type CameraPurpose } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { cameraCopy } from './copy';

const STORAGE_KEY = 'nawba-camera-purpose';

const isPurpose = (value: string | null): value is CameraPurpose =>
  CAMERA_PURPOSES.some((purpose) => purpose === value);

/** The purpose chosen once for this browser session, or null. */
export function usePurpose() {
  const [purpose, setPurpose] = useState<CameraPurpose | null>(null);
  useEffect(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (isPurpose(stored)) setPurpose(stored);
  }, []);
  function choose(next: CameraPurpose | null) {
    if (next) sessionStorage.setItem(STORAGE_KEY, next);
    else sessionStorage.removeItem(STORAGE_KEY);
    setPurpose(next);
  }
  return [purpose, choose] as const;
}

/** Asks why the person watches, and says plainly that it is written down. */
export function PurposeBar({
  purpose,
  locale,
  onChoose,
}: {
  purpose: CameraPurpose | null;
  locale: Locale;
  onChoose: (purpose: CameraPurpose | null) => void;
}) {
  const t = cameraCopy[locale];
  if (purpose) {
    return (
      <div className="ops-panel cam-purpose" data-chosen>
        <span className="cam-purpose-mark" aria-hidden="true" />
        <p>
          <span className="cam-muted">{t.purpose.current}</span>{' '}
          <strong>{t.purposes[purpose]}</strong>
        </p>
        <p className="cam-muted">{t.purpose.recorded}</p>
        <button type="button" className="cam-link" onClick={() => onChoose(null)}>
          {t.purpose.change}
        </button>
      </div>
    );
  }
  return (
    <section className="ops-panel cam-purpose" aria-labelledby="cam-purpose-ask">
      <div className="cam-purpose-text">
        <h2 id="cam-purpose-ask">{t.purpose.ask}</h2>
        <p>{t.purpose.notice}</p>
      </div>
      <div className="cam-purpose-choices">
        {CAMERA_PURPOSES.map((value) => (
          <button
            key={value}
            type="button"
            className="ops-button"
            onClick={() => onChoose(value)}
          >
            {t.purposes[value]}
          </button>
        ))}
      </div>
    </section>
  );
}
