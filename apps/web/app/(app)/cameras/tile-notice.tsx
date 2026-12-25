import type { LinkSnapshot } from '@/lib/media/link';
import { interpolate } from '@/lib/i18n/interpolate';
import { clockOf } from './time';
import type { CameraCopy, TileState } from './copy';

export type StatusTone = 'good' | 'warn' | 'bad' | 'info' | undefined;

export const STATE_TONES: Record<TileState, StatusTone> = {
  purpose: undefined,
  idle: undefined,
  connecting: 'info',
  live: 'good',
  frozen: 'warn',
  reconnecting: 'warn',
  offline: 'bad',
  disabled: undefined,
  unavailable: 'bad',
  refused: 'bad',
};

const RETRYABLE: readonly TileState[] = [
  'reconnecting',
  'offline',
  'unavailable',
  'refused',
];

/** Covers the picture whenever it is not live, with the reason and what follows. */
export function TileNotice({
  state,
  snapshot,
  now,
  timeZone,
  t,
  onRetry,
}: {
  state: TileState;
  snapshot: LinkSnapshot;
  now: number | null;
  timeZone: string;
  t: CameraCopy;
  onRetry: () => void;
}) {
  if (state === 'live') return null;
  const { word, hint } = t.states[state];
  const { retryAt, attempt, lastFrameAt } = snapshot;
  const seconds = retryAt && now ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : null;
  return (
    <div className="cam-notice" role="status">
      <p className="ops-status" data-tone={STATE_TONES[state]}>
        {word}
      </p>
      <p className="cam-notice-hint">{hint}</p>
      {lastFrameAt ? (
        <p className="cam-notice-detail">
          {interpolate(t.wall.lastImage, { time: clockOf(lastFrameAt, timeZone) })}
        </p>
      ) : null}
      {seconds !== null ? (
        <p className="cam-notice-detail" aria-live="off">
          {interpolate(t.wall.nextTry, { attempt, seconds })}
        </p>
      ) : null}
      {RETRYABLE.includes(state) ? (
        <button type="button" className="cam-link" onClick={onRetry}>
          {t.wall.retry}
        </button>
      ) : null}
      {state === 'connecting' ? (
        <span className="cam-progress" aria-hidden="true" />
      ) : null}
    </div>
  );
}
