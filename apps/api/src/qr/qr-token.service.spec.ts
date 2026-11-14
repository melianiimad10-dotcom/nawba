import type { ConfigService } from '@nestjs/config';
import {
  InvalidQrTokenError,
  QrTokenService,
} from './qr-token.service';

const SECRET = 'a'.repeat(40);
const QR_ID = '11111111-1111-4111-8111-111111111111';
const JTI = '22222222-2222-4222-8222-222222222222';
const ORG_ID = '33333333-3333-4333-8333-333333333333';
const BRANCH_ID = '44444444-4444-4444-8444-444444444444';

function configWith(overrides: {
  qrSecret?: string | undefined;
  jwtSecret?: string;
  ttl?: string;
}): ConfigService {
  return {
    get: jest.fn((key: string) => {
      if (key === 'QR_TOKEN_SECRET') return overrides.qrSecret;
      if (key === 'QR_TOKEN_TTL_SECONDS') return overrides.ttl;
      return undefined;
    }),
    getOrThrow: jest.fn((key: string) => {
      if (key === 'JWT_SECRET') {
        return overrides.jwtSecret ?? SECRET;
      }
      throw new Error(`Missing ${key}`);
    }),
  } as unknown as ConfigService;
}

describe('QrTokenService', () => {
  const expiresAt = new Date('2026-11-08T12:05:00.000Z');

  it('creates and verifies a signed token', () => {
    const service = new QrTokenService(configWith({ qrSecret: SECRET }));

    const token = service.createToken({
      jti: JTI,
      qrId: QR_ID,
      organizationId: ORG_ID,
      branchId: BRANCH_ID,
      expiresAt,
    });

    expect(token.split('.')).toHaveLength(2);
    expect(service.verify(token)).toEqual({
      v: 1,
      jti: JTI,
      qrId: QR_ID,
      orgId: ORG_ID,
      branchId: BRANCH_ID,
      exp: Math.floor(expiresAt.getTime() / 1000),
    });
  });

  it('treats a tampered signature as invalid', () => {
    const service = new QrTokenService(configWith({ qrSecret: SECRET }));
    const token = service.createToken({
      jti: JTI,
      qrId: QR_ID,
      organizationId: ORG_ID,
      branchId: BRANCH_ID,
      expiresAt,
    });
    const [body] = token.split('.');
    const tampered = `${body}.${'A'.repeat(43)}`;

    expect(() => service.verify(tampered)).toThrow(InvalidQrTokenError);
  });

  it('rejects malformed token strings', () => {
    const service = new QrTokenService(configWith({ qrSecret: SECRET }));

    expect(() => service.verify('too-short')).toThrow(InvalidQrTokenError);
    expect(() => service.verify(`${'a'.repeat(30)}.`)).toThrow(
      InvalidQrTokenError,
    );
  });

  it('falls back to JWT_SECRET when no QR secret is configured', () => {
    const service = new QrTokenService(
      configWith({ qrSecret: undefined, jwtSecret: SECRET }),
    );

    expect(service.ttlSeconds).toBe(300);
  });

  it('refuses secrets shorter than 32 characters', () => {
    expect(
      () =>
        new QrTokenService(
          configWith({ qrSecret: 'short', jwtSecret: 'short' }),
        ),
    ).toThrow(/at least 32/);
  });

  it('clamps the token TTL to 60-3600 seconds', () => {
    expect(
      new QrTokenService(configWith({ qrSecret: SECRET, ttl: '10' }))
        .ttlSeconds,
    ).toBe(60);
    expect(
      new QrTokenService(configWith({ qrSecret: SECRET, ttl: '9999' }))
        .ttlSeconds,
    ).toBe(3600);
    expect(
      new QrTokenService(configWith({ qrSecret: SECRET, ttl: 'nope' }))
        .ttlSeconds,
    ).toBe(300);
  });

  it('detects expiry from the payload', () => {
    const service = new QrTokenService(configWith({ qrSecret: SECRET }));
    const payload = {
      v: 1 as const,
      jti: JTI,
      qrId: QR_ID,
      orgId: ORG_ID,
      branchId: BRANCH_ID,
      exp: Math.floor(expiresAt.getTime() / 1000),
    };

    expect(service.isExpired(payload, new Date('2026-11-08T12:04:59Z'))).toBe(
      false,
    );
    expect(service.isExpired(payload, new Date('2026-11-08T12:05:00Z'))).toBe(
      true,
    );
  });
});
