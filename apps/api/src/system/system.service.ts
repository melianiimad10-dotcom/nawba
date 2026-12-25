import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SystemStatusDto } from '@nawba/shared';
import { z } from 'zod';
import { MediaClient } from '../cameras/media.client';
import { PrismaService } from '../prisma/prisma.service';

const backupSchema = z.object({
  ok: z.boolean(),
  checkedAt: z.string().datetime(),
  lastAt: z.string().datetime().nullable(),
  bytes: z.number(),
  kept: z.number(),
  freeBytes: z.number(),
});
/** The backup service reports every ten minutes. Silence is a failure. */
const BACKUP_SILENCE_MS = 25 * 60_000;

interface DatabaseRow {
  size: bigint;
  connections: bigint;
  max: number;
  version: string;
}

async function timed<T>(work: () => Promise<T>) {
  const start = performance.now();
  const value = await work();
  return { value, latencyMs: Math.round((performance.now() - start) * 10) / 10 };
}

/** Health of each server. Figures only: no address, path or error detail. */
@Injectable()
export class SystemService {
  private readonly backupFile?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaClient,
    config: ConfigService,
  ) {
    this.backupFile = config.get<string>('BACKUP_STATUS_FILE')?.trim() || undefined;
  }

  async status(now = new Date()): Promise<SystemStatusDto> {
    const [database, video, backup] = await Promise.all([
      this.database(),
      this.video(),
      this.backup(now),
    ]);
    return {
      checkedAt: now.toISOString(),
      api: {
        uptimeSeconds: Math.floor(process.uptime()),
        memoryBytes: process.memoryUsage().rss,
        node: process.versions.node,
      },
      database,
      video,
      backup,
    };
  }

  private async database(): Promise<SystemStatusDto['database']> {
    try {
      const { latencyMs } = await timed(() => this.prisma.$queryRaw`SELECT 1`);
      const [row] = await this.prisma.$queryRaw<DatabaseRow[]>`
        SELECT pg_database_size(current_database()) AS size,
          (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()) AS connections,
          current_setting('max_connections')::int AS max,
          current_setting('server_version') AS version`;
      return {
        state: 'up',
        latencyMs,
        sizeBytes: Number(row.size),
        connections: Number(row.connections),
        maxConnections: row.max,
        version: row.version.split(' ')[0],
      };
    } catch {
      return {
        state: 'down',
        latencyMs: null,
        sizeBytes: null,
        connections: null,
        maxConnections: null,
        version: null,
      };
    }
  }

  private async video(): Promise<SystemStatusDto['video']> {
    if (!this.media.configured) return { state: 'off', latencyMs: null };
    try {
      const { latencyMs } = await timed(() => this.media.paths());
      return { state: 'up', latencyMs };
    } catch {
      return { state: 'down', latencyMs: null };
    }
  }

  private async backup(now: Date): Promise<SystemStatusDto['backup']> {
    if (!this.backupFile) return null;
    try {
      const status = backupSchema.parse(
        JSON.parse(await readFile(this.backupFile, 'utf8')),
      );
      const silent =
        now.getTime() - Date.parse(status.checkedAt) > BACKUP_SILENCE_MS;
      return { ...status, ok: status.ok && !silent };
    } catch {
      return {
        ok: false,
        checkedAt: now.toISOString(),
        lastAt: null,
        bytes: 0,
        kept: 0,
        freeBytes: 0,
      };
    }
  }
}
