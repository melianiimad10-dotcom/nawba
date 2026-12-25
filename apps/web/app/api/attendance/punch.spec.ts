import { PUNCH_DEVICE_HEADER, PUNCH_DEVICE_PATTERN, selfAttendanceEventSchema } from '@nawba/shared';
import { cookies } from 'next/headers';
import { DEVICE_COOKIE, proxyPunch } from './punch';

jest.mock('next/headers', () => ({ cookies: jest.fn(), headers: jest.fn() }));
jest.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'fr' }));
jest.mock('@/lib/security', () => ({ isSameOrigin: () => true }));

const known = 'k'.repeat(43);

/** Sends one punch with these cookies and returns both sides of the exchange. */
async function send(jar: Record<string, string>, status = 201, body: object = { type: 'check_in' }) {
  jest.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      name === DEVICE_COOKIE
        ? jar.device && { name, value: jar.device }
        : { name, value: 'session-of-this-test' },
  } as unknown as Awaited<ReturnType<typeof cookies>>);
  const upstream = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('{}', { status }));
  const request = new Request('http://localhost/api/me/attendance', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const response = await proxyPunch(
    request,
    '/api/me/attendance/events',
    selfAttendanceEventSchema,
    (messages) => messages.me.actionError,
  );
  const init = upstream.mock.calls.at(-1)?.[1];
  return {
    response,
    sent: new Headers(init?.headers).get(PUNCH_DEVICE_HEADER),
    cookie: response.headers.get('set-cookie'),
  };
}

afterEach(() => jest.restoreAllMocks());

describe('punch with a device mark', () => {
  it('creates the mark at the first punch, out of reach of scripts', async () => {
    const { response, sent, cookie } = await send({});
    expect(response.status).toBe(201);
    expect(sent).toMatch(PUNCH_DEVICE_PATTERN);
    expect(cookie).toContain(`${DEVICE_COOKIE}=${sent}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Max-Age=31536000/i);
    expect((await send({})).sent).not.toBe(sent);
  });

  it('sends the same mark afterwards', async () => {
    expect(await send({ device: known })).toMatchObject({ sent: known, cookie: null });
  });

  it('replaces a damaged mark and still punches', async () => {
    const { response, sent, cookie } = await send({ device: 'x; bad' });
    expect(response.status).toBe(201);
    expect(cookie).toContain(sent as string);
  });

  it('leaves no cookie for a refused or invalid punch', async () => {
    expect(await send({}, 400)).toMatchObject({ cookie: null, response: { status: 400 } });
    jest.restoreAllMocks();
    expect((await send({}, 201, { type: 'nap' })).response.status).toBe(400);
  });
});
