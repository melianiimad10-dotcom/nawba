import { ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const queryRaw = jest.fn().mockResolvedValue([{ ok: 1 }]);
  const controller = new HealthController({
    $queryRaw: queryRaw,
  } as unknown as PrismaService);

  beforeEach(() => {
    queryRaw.mockResolvedValue([{ ok: 1 }]);
  });

  it('returns a healthy response', () => {
    const result = controller.check();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('workforce-api');
    expect(result.version).toBe('0.1.0');
    expect(typeof result.timestamp).toBe('string');
  });

  it('reports readiness when the database answers', async () => {
    await expect(controller.ready()).resolves.toMatchObject({
      status: 'ok',
      database: 'up',
    });
  });

  it('fails readiness when the database is unavailable', async () => {
    queryRaw.mockRejectedValueOnce(new Error('database down'));

    await expect(controller.ready()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
