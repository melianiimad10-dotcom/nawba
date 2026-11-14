import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

export interface QrTokenPayload {
  v: 1;
  jti: string;
  qrId: string;
  orgId: string;
  branchId: string;
  exp: number;
}

export class InvalidQrTokenError extends Error {}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Minimal, dependency-free signed token format:
 *   base64url(payload-json) + "." + base64url(HMAC-SHA256(payload))
 *
 * The database stores only the token id (jti) and expiry. The signed value
 * can be re-derived for the current token, so no raw secret is persisted.
 */
@Injectable()
export class QrTokenService {
  private readonly secret: string;
  readonly ttlSeconds: number;

  constructor(config: ConfigService) {
    const secret =
      config.get<string>('QR_TOKEN_SECRET') ??
      config.getOrThrow<string>('JWT_SECRET');

    if (secret.length < 32) {
      throw new Error(
        'QR_TOKEN_SECRET (or JWT_SECRET) must be at least 32 characters.',
      );
    }

    this.secret = secret;
    const configured = Number(
      config.get<string>('QR_TOKEN_TTL_SECONDS') ?? '300',
    );
    this.ttlSeconds = Number.isFinite(configured)
      ? Math.min(3600, Math.max(60, Math.floor(configured)))
      : 300;
  }

  createToken(input: {
    jti?: string;
    qrId: string;
    organizationId: string;
    branchId: string;
    expiresAt: Date;
  }): string {
    const payload: QrTokenPayload = {
      v: 1,
      jti: input.jti ?? randomUUID(),
      qrId: input.qrId,
      orgId: input.organizationId,
      branchId: input.branchId,
      exp: Math.floor(input.expiresAt.getTime() / 1000),
    };
    const body = Buffer.from(
      JSON.stringify(payload),
      'utf8',
    ).toString('base64url');

    return `${body}.${this.sign(body)}`;
  }

  /**
   * Verifies the signature and the payload shape. Expiry is intentionally
   * checked by the caller so an expired token can be recorded as a rejected
   * scan with its token id instead of being treated as malformed.
   */
  verify(token: string): QrTokenPayload {
    if (
      typeof token !== 'string' ||
      token.length < 20 ||
      token.length > 4096
    ) {
      throw new InvalidQrTokenError('Malformed QR token');
    }

    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new InvalidQrTokenError('Malformed QR token');
    }

    const [body, signature] = parts;
    const expected = Buffer.from(this.sign(body), 'base64url');
    const provided = Buffer.from(signature, 'base64url');

    if (
      expected.length !== provided.length ||
      !timingSafeEqual(expected, provided)
    ) {
      throw new InvalidQrTokenError('Invalid QR token signature');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      );
    } catch {
      throw new InvalidQrTokenError('Invalid QR token payload');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new InvalidQrTokenError('Invalid QR token payload');
    }

    const payload = parsed as Record<string, unknown>;

    if (
      payload.v !== 1 ||
      typeof payload.jti !== 'string' ||
      !UUID_PATTERN.test(payload.jti) ||
      typeof payload.qrId !== 'string' ||
      !UUID_PATTERN.test(payload.qrId) ||
      typeof payload.orgId !== 'string' ||
      !UUID_PATTERN.test(payload.orgId) ||
      typeof payload.branchId !== 'string' ||
      !UUID_PATTERN.test(payload.branchId) ||
      typeof payload.exp !== 'number' ||
      !Number.isInteger(payload.exp)
    ) {
      throw new InvalidQrTokenError('Invalid QR token payload');
    }

    return {
      v: 1,
      jti: payload.jti,
      qrId: payload.qrId,
      orgId: payload.orgId,
      branchId: payload.branchId,
      exp: payload.exp,
    };
  }

  isExpired(payload: QrTokenPayload, now = new Date()): boolean {
    return payload.exp * 1000 <= now.getTime();
  }

  private sign(body: string): string {
    return createHmac('sha256', this.secret)
      .update(body)
      .digest('base64url');
  }
}
