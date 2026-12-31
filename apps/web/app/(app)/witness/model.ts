import type { WitnessRecord } from '@nawba/shared';

/** A phone opened every day should never reach this without a check. */
const STALE_MS = 3 * 86_400_000;

export type PhoneState =
  | { kind: 'loading' }
  | { kind: 'good'; tone: 'success' }
  | { kind: 'stale' | 'none' | 'storage'; tone: 'warning' };

/** Which sentence describes this phone; a contradiction is shown before it. */
export function describeState(
  record: WitnessRecord | null | undefined,
  now: number,
): PhoneState {
  if (record === undefined) return { kind: 'loading' };
  if (record === null) return { kind: 'storage', tone: 'warning' };
  if (!record.kept) return { kind: 'none', tone: 'warning' };
  return now - Date.parse(record.kept.checkedAt) > STALE_MS
    ? { kind: 'stale', tone: 'warning' }
    : { kind: 'good', tone: 'success' };
}
