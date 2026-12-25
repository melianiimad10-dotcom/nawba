import type { Punch, PunchKind } from './replay';

/** Waves the map can carry at once, and how long each one lasts. */
export const WAVE_SLOTS = 24;
export const WAVE_SECONDS = 3.2;
/** Under three starts a second, whatever the speed. */
const WAVE_GAP_MS = 400;

export interface Wave {
  branchId: string;
  kind: PunchKind;
}

/**
 * Groups the punches of a branch into one wave. Waves leave together, at most
 * two and a half times a second, and never take the place of a visible one.
 */
export class WaveQueue {
  private readonly waiting = new Map<string, Wave>();
  private ready = -Infinity;

  add(punches: readonly Punch[]): void {
    for (const { branchId, kind } of punches)
      this.waiting.set(`${kind}:${branchId}`, { branchId, kind });
  }

  /** Waves to start now, one per branch at most. `now` is a real clock. */
  take(now: number): Wave[] {
    if (this.waiting.size === 0 || now < this.ready) return [];
    const batch = new Map<string, Wave>();
    for (const [key, wave] of this.waiting) {
      if (batch.size === WAVE_SLOTS) break;
      if (batch.has(wave.branchId)) continue;
      batch.set(wave.branchId, wave);
      this.waiting.delete(key);
    }
    this.ready =
      now + Math.max(WAVE_GAP_MS, (batch.size * WAVE_SECONDS * 1000) / WAVE_SLOTS);
    return [...batch.values()];
  }

  /** Forget what waits, after a jump. The pace is kept. */
  clear(): void {
    this.waiting.clear();
  }
}
