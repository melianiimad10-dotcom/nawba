'use client';

import { useEffect, useState } from 'react';
import type { CameraDto } from '@nawba/shared';

const REFRESH_MS = 10_000;

/** Refresh states and viewer counts. `staleSince` tells when that stopped working. */
export function useCameraList(initial: CameraDto[]) {
  const [cameras, setCameras] = useState(initial);
  const [staleSince, setStaleSince] = useState<number | null>(null);

  useEffect(() => setCameras(initial), [initial]);

  useEffect(() => {
    let lastSuccess = Date.now();
    let ended = false;
    async function refresh() {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch('/api/cameras', { cache: 'no-store' });
        if (!response.ok) throw new Error('refresh failed');
        const next = (await response.json()) as CameraDto[];
        if (ended) return;
        lastSuccess = Date.now();
        setCameras(next);
        setStaleSince(null);
      } catch {
        if (!ended) setStaleSince(lastSuccess);
      }
    }
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const onVisible = () => void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      ended = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return { cameras, staleSince };
}
