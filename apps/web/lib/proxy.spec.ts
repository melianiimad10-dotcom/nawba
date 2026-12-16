import { randomUUID } from 'node:crypto';
import { POST as login } from '../app/api/auth/login/route';
import { POST as logout } from '../app/api/auth/logout/route';
import { POST as employee } from '../app/api/employees/route';
import { POST as user } from '../app/api/users/route';
import { POST as attendance } from '../app/api/attendance/events/route';
import { PATCH as branch } from '../app/api/branches/[id]/route';
import { GET as shifts } from '../app/api/shifts/route';
import { qrScanSchema, updateBranchSchema } from '@nawba/shared';
import { cookies } from 'next/headers';
import { proxyMutation } from './proxy';
import { getMessages } from './i18n/messages';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const originalFetch = global.fetch;
const upstream = jest.fn();
const token = 'test-session';
const scanToken = 'test-qr-value-long-enough';
const fallback = (messages: ReturnType<typeof getMessages>) => messages.qr.scanError;

function scan(body: string, site = 'same-origin') {
  const path = '/api/attendance/qr/scan';
  const request = new Request('https://workforce.example' + path, {
    method: 'POST',
    headers: { 'sec-fetch-site': site },
    body,
  });
  return proxyMutation(request, path, 'POST', qrScanSchema, fallback, 201);
}

beforeEach(() => {
  global.fetch = upstream;
  upstream.mockReset();
  (cookies as jest.Mock).mockResolvedValue({
    get: (name: string) => (name === 'workforce_token' ? { value: token } : undefined),
  });
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe('validated mutations', () => {
  // Malformed JSON and a well-formed but incomplete payload must have
  // the same public error shape. Neither should reach the backend.
  it.each(['{', '{}', '{"token":"short"}'])('rejects invalid input %s', async (body) => {
    const result = await scan(body);
    expect(result.status).toBe(400);
    expect(await result.json()).toEqual({
      message: getMessages('ar').errors.validation,
    });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('keeps the origin check for requests that pass validation', async () => {
    expect((await scan(JSON.stringify({ token: scanToken }), 'cross-site')).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('requires the session cookie', async () => {
    (cookies as jest.Mock).mockResolvedValue({ get: () => undefined });
    expect((await scan(JSON.stringify({ token: scanToken }))).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  // The client cannot choose an action by adding an unexpected property.
  // Check the actual bytes handed to fetch after Zod trims the token.
  it('forwards only normalized data and preserves the creation status', async () => {
    upstream.mockResolvedValue(Response.json({ ok: true }));
    const result = await scan(
      JSON.stringify({ token: ' ' + scanToken + ' ', action: 'check_out' }),
    );
    expect(result.status).toBe(201);
    expect(result.headers.get('cache-control')).toBe('no-store');
    const [url, init] = upstream.mock.calls[0];
    expect(url).toMatch(/\/api\/attendance\/qr\/scan$/);
    expect(init.headers.get('authorization')).toBe('Bearer ' + token);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ token: scanToken });
  });

  it('preserves explicit null for a PATCH and defaults to HTTP 200', async () => {
    upstream.mockResolvedValue(Response.json({ ok: true }));
    const path = '/api/branches/test';
    const request = new Request('https://workforce.example' + path, {
      method: 'PATCH',
      headers: { 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({ address: null }),
    });
    const result = await proxyMutation(
      request,
      path,
      'PATCH',
      updateBranchSchema,
      (messages) => messages.branches.updateError,
    );
    expect(result.status).toBe(200);
    expect(upstream.mock.calls[0][1]).toMatchObject({
      method: 'PATCH',
      body: '{"address":null}',
    });
  });

  it('keeps internal API errors out of the localized response', async () => {
    upstream.mockResolvedValue(Response.json({ message: 'private detail' }, { status: 409 }));
    const result = await scan(JSON.stringify({ token: scanToken }));
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({
      message: fallback(getMessages('ar')),
    });
  });
});

describe('route contracts', () => {
  function post(data: object, site = 'same-origin') {
    return new Request('https://nawba.example/api', {
      method: 'POST',
      headers: { 'sec-fetch-site': site },
      body: JSON.stringify(data),
    });
  }

  it.each([login, logout, employee, user, attendance])(
    'checks origin before a session or body is required (%#)',
    async (handler) => {
      const result = await handler(post({}, 'cross-site'));
      expect(result.status).toBe(403);
      expect(upstream).not.toHaveBeenCalled();
    },
  );

  it('allows login without an old cookie and returns only public account data', async () => {
    (cookies as jest.Mock).mockResolvedValue({ get: () => undefined });
    upstream.mockResolvedValue(Response.json({ accessToken: token, user: { id: 'demo' } }));
    const result = await login(post({ email: 'demo@example.test', password: randomUUID() }));
    expect(result.cookies.get('workforce_token')?.httpOnly).toBe(true);
    expect(await result.json()).toEqual({ user: { id: 'demo' } });
  });

  it('expires a missing session without contacting the backend', async () => {
    (cookies as jest.Mock).mockResolvedValue({ get: () => undefined });
    const result = await logout(post({}));
    expect(result.cookies.get('workforce_token')?.maxAge).toBe(0);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('uses the account organization when creating an employee', async () => {
    const organizationId = 'f3101aab-0991-4bf7-b2cc-3834bdc5bc46';
    const branchId = 'd274ebc5-4b11-49bf-b3ed-c23e6251cc49';
    upstream
      .mockResolvedValueOnce(Response.json({ organizationId }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const result = await employee(
      post({
        organizationId: branchId,
        branchId,
        fullName: 'Demo Employee',
        employeeNumber: '001',
        startDate: '2026-01-01',
      }),
    );
    expect(result.status).toBe(201);
    expect(JSON.parse(upstream.mock.calls[1][1].body).organizationId).toBe(organizationId);
  });

  it('retains the email conflict translation', async () => {
    upstream.mockResolvedValue(Response.json({}, { status: 409 }));
    const result = await user(
      post({
        fullName: 'Demo User',
        email: 'demo@example.test',
        roleNames: ['employee'],
      }),
    );
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({
      message: getMessages('ar').users.emailTaken,
    });
  });

  it('passes the encoded ID and explicit null through the branch route', async () => {
    upstream.mockResolvedValue(Response.json({ ok: true }));
    const result = await branch(
      new Request('https://nawba.example/api/branches/a%2Fb', {
        method: 'PATCH',
        headers: { 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({ address: null }),
      }),
      { params: Promise.resolve({ id: 'a/b' }) },
    );
    expect(result.status).toBe(200);
    expect(upstream.mock.calls[0][0]).toMatch(/\/branches\/a%2Fb$/);
    expect(JSON.parse(upstream.mock.calls[0][1].body)).toEqual({
      address: null,
    });
  });

  it('preserves repeated query keys when listing shifts', async () => {
    upstream.mockResolvedValue(Response.json([]));
    const response = await shifts(new Request('https://nawba.example/api/shifts?x=1&x=2'));
    expect(response.status).toBe(200);
    expect(upstream.mock.calls[0][0]).toMatch(/\/api\/shifts\?x=1&x=2$/);
  });
});
