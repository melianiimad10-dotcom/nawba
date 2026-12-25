import type { CameraStream } from '@nawba/shared';
import { failureOf, MediaError, type MediaFailure } from './errors';
import { FrameMonitor } from './frames';
import type { MediaTarget } from './negotiate';
import type { ConnectionHandlers, MediaConnection } from './whep';

export type LinkState =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'frozen'
  | 'reconnecting'
  | 'offline'
  | 'disabled'
  | 'unavailable'
  | 'refused';

export interface LinkSnapshot {
  state: LinkState;
  stream: MediaStream | null;
  /** Measured values, null while unknown. */
  width: number | null;
  height: number | null;
  fps: number | null;
  lastFrameAt: number | null;
  attempt: number;
  /** Moment of the next automatic attempt, if one is planned. */
  retryAt: number | null;
}

/** A permission to connect. Only viewings carry a register entry. */
export type Grant = CameraStream & {
  accessId?: string;
  keepAliveSeconds?: number;
};
export type Confirmation = 'ok' | 'ended' | 'refused' | 'failed';

export interface LinkSource {
  authorize: () => Promise<Grant>;
  connect: (
    target: MediaTarget,
    handlers: ConnectionHandlers,
  ) => Promise<MediaConnection>;
  /** Confirm the viewing in the register. */
  confirm?: (accessId: string) => Promise<Confirmation>;
  release?: (accessId: string) => void;
  /** Browsers stop decoding in a hidden tab, which is not a frozen camera. */
  isVisible: () => boolean;
}

const TICK_MS = 1000;
export const FROZEN_AFTER_MS = 2500;
export const RESTART_AFTER_MS = 10_000;
const STABLE_AFTER_MS = 10_000;
const EXPIRY_MARGIN_MS = 5000;
/** A viewing that cannot be confirmed twice in a row stops. */
const MAX_MISSED_CONFIRMATIONS = 2;
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15_000, 30_000];

export const EMPTY_SNAPSHOT: LinkSnapshot = {
  state: 'idle',
  stream: null,
  width: null,
  height: null,
  fps: null,
  lastFrameAt: null,
  attempt: 0,
  retryAt: null,
};

/** Wait before attempt number `attempt` (from 1), at most 30 seconds. */
export function retryDelay(attempt: number): number {
  const index = Math.min(Math.max(attempt, 1), RETRY_DELAYS_MS.length) - 1;
  return RETRY_DELAYS_MS[index];
}

/**
 * Keeps one video link alive: permission, connection, real measurements,
 * reconnection and cleanup. It owns no element, so it can be tested alone.
 */
export class MediaLink {
  private snapshot = EMPTY_SNAPSHOT;
  /** Changes at each start, stop and loss: late answers are then ignored. */
  private run = 0;
  private running = false;
  private grant: Grant | null = null;
  private connection: MediaConnection | null = null;
  private abort: AbortController | null = null;
  private monitor = new FrameMonitor();
  private ticker: ReturnType<typeof setInterval> | undefined;
  private confirmer: ReturnType<typeof setInterval> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private missed = 0;
  private waitingSince = 0;
  private liveSince: number | null = null;

  constructor(
    private readonly source: LinkSource,
    private readonly onChange: (snapshot: LinkSnapshot) => void,
  ) {}

  start() {
    if (this.running) return;
    this.running = true;
    void this.open('connecting');
  }

  /** Try again now, for example when the user asks for it. */
  restart() {
    this.stop();
    this.start();
  }

  /** Close the video, the server session and the register entry. */
  stop() {
    this.running = false;
    this.closeConnection();
    this.releaseGrant();
    this.set({ ...EMPTY_SNAPSHOT });
  }

  private set(change: Partial<LinkSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.onChange(this.snapshot);
  }

  private async open(state: LinkState) {
    const run = ++this.run;
    const abort = new AbortController();
    this.abort = abort;
    this.set({ state, retryAt: null });
    try {
      const grant = await this.currentGrant(run);
      const connection = await this.source.connect(
        { url: grant.url, token: grant.token, signal: abort.signal },
        {
          onStream: (stream) => run === this.run && this.set({ stream }),
          onLost: () => run === this.run && this.lost(),
        },
      );
      if (run !== this.run) {
        connection.close();
        return;
      }
      this.connection = connection;
      this.waitingSince = Date.now();
      this.ticker = setInterval(() => void this.tick(run), TICK_MS);
    } catch (error) {
      if (run === this.run) this.fail(failureOf(error));
    }
  }

  private async currentGrant(run: number): Promise<Grant> {
    const valid =
      this.grant && Date.parse(this.grant.expiresAt) - EXPIRY_MARGIN_MS > Date.now();
    if (this.grant && valid) return this.grant;
    this.releaseGrant();
    const grant = await this.source.authorize();
    if (run !== this.run) {
      if (grant.accessId) this.source.release?.(grant.accessId);
      throw new MediaError('unavailable');
    }
    this.grant = grant;
    this.missed = 0;
    if (grant.accessId && grant.keepAliveSeconds) {
      this.confirmer = setInterval(
        () => void this.confirm(grant),
        grant.keepAliveSeconds * 1000,
      );
    }
    return grant;
  }

  private async confirm(grant: Grant) {
    const result = (await this.source.confirm?.(grant.accessId ?? '')) ?? 'ok';
    if (this.grant !== grant) return;
    if (result === 'ok') {
      this.missed = 0;
      return;
    }
    if (result === 'refused') return this.fail('refused');
    if (result === 'ended') {
      this.releaseGrant(false);
      return this.lost();
    }
    this.missed += 1;
    if (this.missed >= MAX_MISSED_CONFIRMATIONS) this.fail('unavailable');
  }

  private async tick(run: number) {
    const sample = await this.connection?.sample().catch(() => null);
    if (run !== this.run) return;
    const now = Date.now();
    if (!this.source.isVisible()) {
      this.monitor.pause();
      this.waitingSince = now;
      return;
    }
    const fps = sample ? this.monitor.push(sample) : null;
    const { lastFrameAt } = this.monitor;
    const age = now - (lastFrameAt ?? this.waitingSince);
    if (age >= RESTART_AFTER_MS) return this.lost();
    const frozen = age >= FROZEN_AFTER_MS;
    const shown = this.snapshot.state === 'live' || this.snapshot.state === 'frozen';
    if (!lastFrameAt && !(shown && frozen)) return;
    this.trackStability(frozen, now);
    this.set({
      state: frozen ? 'frozen' : 'live',
      width: sample?.width ?? this.snapshot.width,
      height: sample?.height ?? this.snapshot.height,
      fps: frozen ? null : fps,
      lastFrameAt: lastFrameAt ?? this.snapshot.lastFrameAt,
    });
  }

  /** Only a picture that lasts resets the wait between attempts. */
  private trackStability(frozen: boolean, now: number) {
    if (frozen) this.liveSince = null;
    else this.liveSince ??= now;
    if (this.liveSince && now - this.liveSince >= STABLE_AFTER_MS) {
      this.snapshot = { ...this.snapshot, attempt: 0 };
    }
  }

  private lost() {
    this.closeConnection();
    this.retryLater('reconnecting');
  }

  private fail(code: MediaFailure) {
    this.closeConnection();
    this.releaseGrant();
    if (code === 'expired') return this.retryLater('reconnecting');
    if (code === 'unavailable') return this.retryLater('unavailable');
    if (code === 'offline') return this.retryLater('offline');
    this.running = false;
    this.set({ ...EMPTY_SNAPSHOT, state: code });
  }

  private retryLater(state: LinkState) {
    const attempt = this.snapshot.attempt + 1;
    const delay = retryDelay(attempt);
    this.set({
      ...EMPTY_SNAPSHOT,
      state,
      attempt,
      lastFrameAt: this.snapshot.lastFrameAt,
      retryAt: Date.now() + delay,
    });
    this.retry = setTimeout(() => void this.open(state), delay);
  }

  private closeConnection() {
    this.run += 1;
    clearInterval(this.ticker);
    clearTimeout(this.retry);
    this.abort?.abort();
    this.abort = null;
    this.connection?.close();
    this.connection = null;
    this.liveSince = null;
    this.monitor = new FrameMonitor();
  }

  private releaseGrant(tellServer = true) {
    clearInterval(this.confirmer);
    const accessId = this.grant?.accessId;
    this.grant = null;
    if (accessId && tellServer) this.source.release?.(accessId);
  }
}
