'use client';

import { useEffect, useState } from 'react';

/** Keep the screen on while `wanted`. Returns whether the browser agreed. */
export function useWakeLock(wanted: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!wanted || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    async function acquire() {
      if (document.visibilityState !== 'visible' || lock?.released === false) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (ended) {
          await next.release();
          return;
        }
        lock = next;
        setHeld(true);
        next.addEventListener('release', () => setHeld(false));
      } catch {
        // Refused in battery saver: the page then says the screen may turn off.
        setHeld(false);
      }
    }
    // The browser releases the lock of a hidden page.
    const onChange = () => void acquire();
    void acquire();
    document.addEventListener('visibilitychange', onChange);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', onChange);
      void lock?.release();
      setHeld(false);
    };
  }, [wanted]);
  return held;
}
