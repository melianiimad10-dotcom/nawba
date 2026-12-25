import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { redactCredentials } from './camera.address';
import { PrismaService } from '../prisma/prisma.service';
import { CameraMedia, PROBE_PATH_PREFIX } from './camera.media';
import { CAMERA_PATH_PREFIX, CameraSecrets } from './camera.secrets';
import { KEEP_ALIVE_SECONDS } from './camera-views.service';
import { MediaClient, type MediaSession } from './media.client';

const SWEEP_INTERVAL_MS = KEEP_ALIVE_SECONDS * 1000;
/** Two confirmations may be lost before a viewing is considered over. */
const STALE_AFTER_MS = 3 * KEEP_ALIVE_SECONDS * 1000;
const PROBE_MAX_AGE_SECONDS = 60;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function isAbandonedProbe(path: string, now: Date): boolean {
  const started = Number(path.slice(PROBE_PATH_PREFIX.length).split('-')[0]);
  return !(now.getTime() / 1000 - started < PROBE_MAX_AGE_SECONDS);
}

/**
 * Brings the register and the media server back in line. Each step can run in
 * several API instances at once: a row is closed only if nobody touched it
 * since it was read, and cutting the same connection twice is harmless.
 */
@Injectable()
export class CameraSweepService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CameraSweepService.name);
  private readonly reportedAudio = new Set<string>();
  private timer?: NodeJS.Timeout;
  private sweeping = false;
  private probing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: MediaClient,
    private readonly secrets: CameraSecrets,
    private readonly media: CameraMedia,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Testing many cameras takes time and must not delay the rest. */
  private async tick(): Promise<void> {
    if (!this.sweeping) {
      this.sweeping = true;
      await this.attempt(() => this.sweep());
      this.sweeping = false;
    }
    if (!this.probing) {
      this.probing = true;
      await this.attempt(() => this.probe());
      this.probing = false;
    }
  }

  private async attempt(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.warn(`Postponed: ${redactCredentials(reason)}`);
    }
  }

  private enabledCameras() {
    return this.prisma.camera.findMany({
      where: { enabled: true, archivedAt: null },
      select: { id: true, source: true, encryptedUrl: true },
    });
  }

  /** Refreshes the status of the IP cameras that nobody is watching. */
  async probe(): Promise<void> {
    if (!this.client.configured) return;
    await this.media.probeIdle(await this.enabledCameras());
  }

  /** One full pass. */
  async sweep(now = new Date()): Promise<void> {
    await this.closeStale(now);
    if (!this.client.configured) return;
    // Read before the database: whatever is connected here was allowed by a
    // row that already exists.
    const [sessions, paths, configured] = await Promise.all([
      this.client.sessions(),
      this.client.paths(),
      this.client.configuredPaths(),
    ]);
    const cameras = await this.enabledCameras();
    const byPath = new Map(
      cameras.map((camera) => [this.secrets.pathFor(camera.id), camera]),
    );
    await this.removePaths(configured, byPath, now);
    await this.kickUnregistered(sessions);
    for (const { name, hasAudio } of paths) {
      const camera = byPath.get(name);
      if (hasAudio && camera) await this.refuseAudio(camera, name, sessions);
    }
  }

  /** Ends the viewings whose page stopped answering, at their last sign. */
  private async closeStale(now: Date): Promise<void> {
    const limit = new Date(now.getTime() - STALE_AFTER_MS);
    const stale = await this.prisma.cameraAccess.findMany({
      where: { endedAt: null, lastSeenAt: { lt: limit } },
      select: { id: true, lastSeenAt: true },
    });
    for (const { id, lastSeenAt } of stale) {
      await this.prisma.cameraAccess.updateMany({
        where: { id, endedAt: null, lastSeenAt },
        data: { endedAt: lastSeenAt },
      });
    }
  }

  private async removePaths(
    configured: string[],
    allowed: Map<string, unknown>,
    now: Date,
  ): Promise<void> {
    for (const name of configured) {
      const orphan = name.startsWith(CAMERA_PATH_PREFIX) && !allowed.has(name);
      const abandoned =
        name.startsWith(PROBE_PATH_PREFIX) && isAbandonedProbe(name, now);
      if (orphan || abandoned) await this.client.removePath(name);
    }
  }

  private async kickUnregistered(sessions: MediaSession[]): Promise<void> {
    const viewers = sessions.filter(({ state }) => state === 'read');
    const ids = viewers.flatMap(({ user }) =>
      user && UUID.test(user) ? [user] : [],
    );
    const open = await this.prisma.cameraAccess.findMany({
      where: { id: { in: ids }, endedAt: null },
      select: { id: true },
    });
    const allowed = new Set(open.map(({ id }) => id));
    for (const { id, user } of viewers) {
      if (!user || !allowed.has(user)) await this.client.kick(id);
    }
  }

  /**
   * Nawba never uses sound. A phone that sends some is disconnected. The media
   * server cannot remove it from an IP camera, whose microphone has to be
   * turned off in its own settings.
   */
  private async refuseAudio(
    camera: { id: string; source: string },
    path: string,
    sessions: MediaSession[],
  ): Promise<void> {
    if (camera.source === 'device') {
      const publishers = sessions.filter(
        (session) => session.path === path && session.state === 'publish',
      );
      for (const { id } of publishers) await this.client.kick(id);
    }
    if (this.reportedAudio.has(camera.id)) return;
    this.reportedAudio.add(camera.id);
    this.logger.warn(
      `Camera ${camera.id} sends sound: turn its microphone off`,
    );
  }
}
