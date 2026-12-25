import { Logger } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { CameraMedia } from './camera.media';
import { CameraSweepService } from './camera-sweep.service';
import { ACCESS_ID, CAMERA_ID, testSecrets } from './cameras.test-helpers';
import type { MediaClient } from './media.client';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const ENDED_ACCESS = '10000000-0000-4000-8000-000000000005';

describe('CameraSweepService', () => {
  const { secrets } = testSecrets();
  const path = secrets.pathFor(CAMERA_ID);
  const access = { findMany: jest.fn(), updateMany: jest.fn() };
  const camera = { findMany: jest.fn() };
  const client = {
    configured: true,
    sessions: jest.fn(),
    paths: jest.fn(),
    configuredPaths: jest.fn(),
    removePath: jest.fn(),
    kick: jest.fn(),
  };
  const service = new CameraSweepService(
    { cameraAccess: access, camera } as unknown as PrismaService,
    client as unknown as MediaClient,
    secrets,
    {} as CameraMedia,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    client.configured = true;
    client.sessions.mockResolvedValue([]);
    client.paths.mockResolvedValue([]);
    client.configuredPaths.mockResolvedValue([]);
    camera.findMany.mockResolvedValue([{ id: CAMERA_ID, source: 'device' }]);
    access.findMany.mockResolvedValue([]);
  });

  it('ends a silent viewing at its last sign, unless it moved since', async () => {
    client.configured = false;
    const lastSeenAt = new Date('2026-12-22T09:58:00.000Z');
    access.findMany.mockResolvedValue([{ id: ACCESS_ID, lastSeenAt }]);
    await service.sweep(NOW);
    expect(access.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          endedAt: null,
          lastSeenAt: { lt: new Date('2026-12-22T09:59:15.000Z') },
        },
      }),
    );
    expect(access.updateMany).toHaveBeenCalledWith({
      where: { id: ACCESS_ID, endedAt: null, lastSeenAt },
      data: { endedAt: lastSeenAt },
    });
  });

  it('cuts connections without an open viewing, and only those', async () => {
    client.sessions.mockResolvedValue([
      { id: 's-open', path, state: 'read', user: ACCESS_ID },
      { id: 's-ended', path, state: 'read', user: ENDED_ACCESS },
      { id: 's-unknown', path, state: 'read', user: '' },
      { id: 's-camera', path, state: 'publish', user: CAMERA_ID },
    ]);
    access.findMany.mockImplementation(async ({ where }) =>
      where.id ? [{ id: ACCESS_ID }] : [],
    );
    await service.sweep(NOW);
    expect(client.kick.mock.calls).toEqual([['s-ended'], ['s-unknown']]);
  });

  it('removes the paths of disabled cameras and forgotten tests', async () => {
    const seconds = NOW.getTime() / 1000;
    const orphan = secrets.pathFor(ENDED_ACCESS);
    client.configuredPaths.mockResolvedValue([
      path,
      orphan,
      `probe-${seconds - 5}-aa`,
      `probe-${seconds - 90}-bb`,
      'probe-broken',
      'added-by-hand',
    ]);
    await service.sweep(NOW);
    expect(client.removePath.mock.calls.flat()).toEqual([
      orphan,
      `probe-${seconds - 90}-bb`,
      'probe-broken',
    ]);
  });

  it('disconnects a phone that sends sound', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    client.paths.mockResolvedValue([
      { name: path, ready: true, hasAudio: true },
    ]);
    client.sessions.mockResolvedValue([
      { id: 's-camera', path, state: 'publish', user: CAMERA_ID },
    ]);
    await service.sweep(NOW);
    expect(client.kick.mock.calls).toEqual([['s-camera']]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
