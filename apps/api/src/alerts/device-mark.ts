import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, hkdfSync } from 'node:crypto';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PUNCH_DEVICE_HEADER, PUNCH_DEVICE_PATTERN } from '@nawba/shared';
import type { NextFunction, Request, Response } from 'express';

interface Owner {
  organizationId: string;
  employeeId: string;
}
/** Turns the mark of the current request into the digest of one organization. */
type Digest = (organizationId: string) => string;
const current = new AsyncLocalStorage<Digest>();

/** The same browser gives unrelated digests in two organizations. */
export function deviceDigest(key: Buffer, organizationId: string, mark: string): string {
  return createHmac('sha256', key).update(`${organizationId}:${mark}`).digest('hex');
}

/** Its own key, derived from the server secret, for this use only. */
export function deviceKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, '', 'nawba-punch-device-v1', 32));
}

/**
 * Keeps the browser's random mark for the length of a punch request. A missing
 * or malformed mark is ignored: it never stops a punch.
 */
@Injectable()
export class DeviceMarkMiddleware implements NestMiddleware {
  private readonly key: Buffer;

  constructor(config: ConfigService) {
    this.key = deviceKey(config.getOrThrow<string>('JWT_SECRET'));
  }

  use(request: Request, _response: Response, next: NextFunction): void {
    const mark = request.headers[PUNCH_DEVICE_HEADER];
    if (typeof mark !== 'string' || !PUNCH_DEVICE_PATTERN.test(mark)) {
      next();
      return;
    }
    current.run((organizationId) => deviceDigest(this.key, organizationId, mark), next);
  }
}

/**
 * Spread into the data of a new attendance event: the mark is written in the
 * same transaction as the event, or not at all when the request carries none.
 */
export function punchDevice(owner: Owner): {
  punchDevice?: { create: Owner & { deviceMark: string } };
} {
  const digest = current.getStore();
  if (!digest) return {};
  return {
    punchDevice: { create: { ...owner, deviceMark: digest(owner.organizationId) } },
  };
}
