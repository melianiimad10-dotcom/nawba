import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import type { MediaClient } from '../cameras/media.client';
import type { PrismaService } from '../prisma/prisma.service';
import { SystemService } from './system.service';

const NOW = new Date('2026-12-23T10:00:00Z');
const REPORT = {
  ok: true,
  checkedAt: '2026-12-23T09:55:00Z',
  lastAt: '2026-12-23T02:00:00Z',
  bytes: 1000,
  kept: 3,
  freeBytes: 5000,
};

describe('SystemService', () => {
  let folder: string;
  let file: string;
  const query = jest.fn();
  const media = { configured: true, paths: jest.fn() };
  const service = (path?: string) =>
    new SystemService(
      { $queryRaw: query } as unknown as PrismaService,
      media as unknown as MediaClient,
      { get: () => path } as unknown as ConfigService,
    );

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'nawba-system-'));
    file = join(folder, 'backup.json');
    media.configured = true;
    media.paths.mockResolvedValue([]);
    query.mockResolvedValue([
      { size: 10n, connections: 2n, max: 100, version: '16.16 (Alpine)' },
    ]);
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it('reports every service as up', async () => {
    await writeFile(file, JSON.stringify(REPORT));
    const status = await service(file).status(NOW);
    expect(status.database).toMatchObject({ state: 'up', sizeBytes: 10, version: '16.16' });
    expect(status.video.state).toBe('up');
    expect(status.backup).toEqual(REPORT);
  });

  it('reports failures without their details', async () => {
    query.mockRejectedValue(new Error('password=secret'));
    media.paths.mockRejectedValue(new Error('http://inside'));
    const status = await service().status(NOW);
    expect([status.database.state, status.video.state]).toEqual(['down', 'down']);
    expect(status.backup).toBeNull();
    expect(JSON.stringify(status)).not.toMatch(/secret|inside/);
  });

  it.each([
    ['a silent service', JSON.stringify({ ...REPORT, checkedAt: '2026-12-23T09:00:00Z' })],
    ['an unreadable report', '{'],
  ])('counts %s as a failed backup', async (_, content) => {
    await writeFile(file, content);
    expect((await service(file).status(NOW)).backup?.ok).toBe(false);
  });

  it('separates a missing video server from a broken one', async () => {
    media.configured = false;
    expect((await service().status(NOW)).video.state).toBe('off');
  });
});
