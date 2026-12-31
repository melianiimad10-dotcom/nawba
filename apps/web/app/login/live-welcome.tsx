'use client';

import { useEffect, useState } from 'react';
import { LiveCanvas, type LiveScene } from '@/components/scene/live-canvas';
import type { MapScene } from '@/components/scene/map-scene';
import type { Locale } from '@/lib/i18n/locales';

const WAVE_EVERY_MS = 2300;
/** Large cities, longitude then latitude. No company data is shown here. */
const CITIES = [
  [3.06, 36.75],
  [-0.63, 35.7],
  [6.61, 36.37],
  [7.75, 36.9],
  [5.33, 31.95],
  [1.32, 34.84],
  [5.52, 22.79],
  [-2.22, 31.62],
] as const;

/** The national map behind the sign-in form. */
export function LiveWelcome({ locale, label }: { locale: Locale; label: string }) {
  const [scene, setScene] = useState<LiveScene<MapScene> | null>(null);

  useEffect(() => {
    if (!scene) return;
    let turn = 0;
    const timer = setInterval(() => {
      if (document.hidden) return;
      const [longitude, latitude] = CITIES[(turn * 3) % CITIES.length] ?? CITIES[0];
      turn += 1;
      scene.model.ripple(longitude, latitude);
    }, WAVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [scene]);

  const load = async () => {
    const { MapScene: Model } = await import('@/components/scene/map-scene');
    return new Model([]);
  };
  return (
    <LiveCanvas
      className="welcome-live"
      load={load}
      label={label}
      locale={locale}
      onReady={setScene}
    />
  );
}
