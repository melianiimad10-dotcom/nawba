import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Camera } from '@prisma/client';
import type { CameraStatus } from '@nawba/shared';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { normalizeCameraAddress } from './camera.address';
import { CameraSecrets } from './camera.secrets';
import { MediaClient, type MediaPathConfig } from './media.client';

export const PROBE_PATH_PREFIX = 'probe-';
/** Long enough for one attempt: cameras lock out repeated failed logins. */
const PROBE_WAIT_MS = 4_500;
const PROBE_POLL_MS = 500;
const PROBE_INTERVAL_MS = 5 * 60_000;
/** After this delay an old answer says nothing about the present. */
const PROBE_VALIDITY_MS = 3 * PROBE_INTERVAL_MS;

export interface CameraState {
  status: CameraStatus;
  viewers: number;
}

type CameraSourceFields = Pick<Camera, 'id' | 'source' | 'encryptedUrl'>;

/**
 * Links camera rows to the media server. An IP camera is only opened while
 * someone watches it, so its status between two viewings comes from a short
 * test connection that nobody can see.
 */
@Injectable()
export class CameraMedia implements OnModuleDestroy {
  private readonly logger = new Logger(CameraMedia.name);
  private readonly probes = new Map<string, { online: boolean; at: number }>();
  private readonly stopping = new AbortController();

  constructor(
    private readonly client: MediaClient,
    private readonly secrets: CameraSecrets,
  ) {}

  onModuleDestroy(): void {
    this.stopping.abort();
  }

  /** Status and number of viewers of each camera, by camera id. */
  async states(
    cameras: Pick<Camera, 'id' | 'source' | 'enabled'>[],
  ): Promise<Map<string, CameraState>> {
    const live = await this.liveState();
    return new Map(
      cameras.map((camera) => {
        if (!camera.enabled) {
          return [camera.id, { status: 'disabled', viewers: 0 }];
        }
        if (!live) return [camera.id, { status: 'unavailable', viewers: 0 }];
        const path = this.secrets.pathFor(camera.id);
        const viewers = live.viewers.get(path)?.size ?? 0;
        const status = live.ready.has(path)
          ? 'online'
          : this.idleStatus(camera);
        return [camera.id, { status, viewers }];
      }),
    );
  }

  /** Makes sure the media server knows the camera. */
  async open(camera: CameraSourceFields): Promise<void> {
    await this.client.ensurePath(
      this.secrets.pathFor(camera.id),
      this.pathConfig(camera, true),
    );
  }

  /** Cuts everyone off. If it fails now, the next sweep does it. */
  async close(cameraId: string): Promise<void> {
    this.probes.delete(cameraId);
    if (!this.client.configured) return;
    try {
      await this.client.removePath(this.secrets.pathFor(cameraId));
    } catch {
      this.logger.warn(`Camera ${cameraId} will be cut by the next sweep`);
    }
  }

  /** Tests the IP cameras whose last answer is getting old, one at a time. */
  async probeIdle(cameras: CameraSourceFields[]): Promise<void> {
    const ready = new Set(
      (await this.client.paths()).filter((p) => p.ready).map((p) => p.name),
    );
    for (const camera of cameras) {
      if (camera.source !== 'rtsp' || this.stopping.signal.aborted) continue;
      const last = this.probes.get(camera.id);
      if (last && Date.now() - last.at < PROBE_INTERVAL_MS) continue;
      const online =
        ready.has(this.secrets.pathFor(camera.id)) ||
        (await this.probe(camera));
      this.probes.set(camera.id, { online, at: Date.now() });
    }
  }

  private async probe(camera: CameraSourceFields): Promise<boolean> {
    let config: MediaPathConfig;
    try {
      config = this.pathConfig(camera, false);
    } catch {
      // The key changed, or the row was altered: the camera cannot be opened.
      return false;
    }
    const seconds = Math.floor(Date.now() / 1000);
    const name = `${PROBE_PATH_PREFIX}${seconds}-${randomBytes(16).toString('hex')}`;
    await this.client.ensurePath(name, config);
    try {
      for (let waited = 0; waited < PROBE_WAIT_MS; waited += PROBE_POLL_MS) {
        await sleep(PROBE_POLL_MS, undefined, { signal: this.stopping.signal });
        const path = (await this.client.paths()).find((p) => p.name === name);
        if (path?.ready) return true;
      }
      return false;
    } finally {
      await this.client.removePath(name);
    }
  }

  private async liveState() {
    if (!this.client.configured) return null;
    try {
      const [paths, sessions] = await Promise.all([
        this.client.paths(),
        this.client.sessions(),
      ]);
      const viewers = new Map<string, Set<string>>();
      for (const { path, state, user, id } of sessions) {
        if (state !== 'read') continue;
        const known = viewers.get(path) ?? new Set<string>();
        viewers.set(path, known.add(user || id));
      }
      const ready = paths.filter((path) => path.ready).map(({ name }) => name);
      return { ready: new Set(ready), viewers };
    } catch {
      return null;
    }
  }

  private idleStatus(camera: Pick<Camera, 'id' | 'source'>): CameraStatus {
    if (camera.source === 'device') return 'offline';
    const last = this.probes.get(camera.id);
    if (!last || Date.now() - last.at > PROBE_VALIDITY_MS) return 'unavailable';
    return last.online ? 'online' : 'offline';
  }

  private pathConfig(
    camera: CameraSourceFields,
    sourceOnDemand: boolean,
  ): MediaPathConfig {
    if (camera.source === 'device') {
      return { source: 'publisher', sourceOnDemand: false };
    }
    const url = this.secrets.decryptUrl(camera.id, camera.encryptedUrl ?? '');
    return { source: normalizeCameraAddress(url), sourceOnDemand };
  }
}
