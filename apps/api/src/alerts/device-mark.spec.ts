import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { PUNCH_DEVICE_HEADER } from '@nawba/shared';
import type { Request, Response } from 'express';
import { DeviceMarkMiddleware, punchDevice } from './device-mark';

const secret = randomBytes(32).toString('hex');
const config = { getOrThrow: () => secret } as unknown as ConfigService;
const mark = randomBytes(32).toString('base64url');
const owner = { organizationId: 'org', employeeId: 'emp' };

/** What an event created during a request with this header would receive. */
function during(header: string | string[] | undefined, who = owner) {
  let data: ReturnType<typeof punchDevice> = {};
  const request = { headers: { [PUNCH_DEVICE_HEADER]: header } } as unknown as Request;
  new DeviceMarkMiddleware(config).use(request, {} as Response, () => {
    data = punchDevice(who);
  });
  return data.punchDevice?.create;
}

describe('device mark', () => {
  it('stores a digest, never the mark', () => {
    const stored = during(mark);
    expect(stored).toMatchObject(owner);
    expect(stored?.deviceMark).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(mark);
    expect(during(mark)).toEqual(stored);
  });

  it('gives unrelated digests in two organizations', () => {
    expect(during(mark, { ...owner, organizationId: 'other' })?.deviceMark).not.toBe(
      during(mark)?.deviceMark,
    );
  });

  it.each([undefined, '', 'short', `${mark}x`, `${mark.slice(1)}'`, [mark, mark]])(
    'lets the punch through without a usable mark (%s)',
    (header) => {
      expect(during(header)).toBeUndefined();
    },
  );

  it('keeps nothing after the request', () => {
    during(mark);
    expect(punchDevice(owner)).toEqual({});
  });
});
