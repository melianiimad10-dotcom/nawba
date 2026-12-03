import { isSameOrigin } from './security';

const originalOrigin = process.env.WEB_PUBLIC_ORIGIN;
const target = 'https://workforce.example';
const request = (headers: Record<string, string>) =>
  new Request(target + '/api/auth/login', {
    method: 'POST',
    headers: { host: 'workforce.example', ...headers },
  });

beforeEach(() => { delete process.env.WEB_PUBLIC_ORIGIN; });
afterEach(() => {
  if (originalOrigin === undefined) delete process.env.WEB_PUBLIC_ORIGIN;
  else process.env.WEB_PUBLIC_ORIGIN = originalOrigin;
});

describe('origin checks for web mutations', () => {
  it('accepts the exact origin or same-origin fetch metadata', () => {
    expect(isSameOrigin(request({ origin: target }))).toBe(true);
    expect(isSameOrigin(request({ 'sec-fetch-site': 'same-origin' }))).toBe(true);
  });

  it.each([
    {},
    { 'sec-fetch-site': 'none' },
    { origin: 'null' },
    { origin: 'http://workforce.example' },
    { origin: 'https://workforce.example:8443' },
    { origin: 'https://other.example' },
    { origin: target, 'sec-fetch-site': 'same-site' },
    { origin: target, 'sec-fetch-site': 'cross-site' },
  ] as Record<string, string>[])('rejects unverified origin %j', (headers) => {
    expect(isSameOrigin(request(headers))).toBe(false);
  });

  it('uses the configured public origin behind a reverse proxy', () => {
    process.env.WEB_PUBLIC_ORIGIN = target;
    expect(isSameOrigin(request({ origin: target, host: 'internal:8080' }))).toBe(true);
    expect(isSameOrigin(request({ origin: 'https://internal:8080', host: 'internal:8080' }))).toBe(false);
  });
});
