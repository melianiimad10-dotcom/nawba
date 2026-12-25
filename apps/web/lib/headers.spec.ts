import config from '../next.config';
import { pagePolicy } from './csp';

describe('Deployment security headers', () => {
  it('does not advertise Next.js and prevents caching of API responses', async () => {
    expect(config.poweredByHeader).toBe(false);
    const rules = await config.headers();
    expect(
      rules.find((rule) => rule.source === '/api/:path*')?.headers,
    ).toContainEqual({
      key: 'Cache-Control',
      value: 'private, no-store',
    });
  });

  it('rejects embedding and object-based content', async () => {
    const rules = await config.headers();
    const headers = rules.find((rule) => rule.source === '/(.*)')?.headers;
    expect(headers).toContainEqual({ key: 'X-Frame-Options', value: 'DENY' });
    const files = rules.find((rule) => rule.source.includes('html'))?.headers;
    expect(files?.[0].value).toContain("object-src 'none'");
    expect(pagePolicy('abc', false)).toContain("object-src 'none'");
  });

  it('runs only the scripts of the page itself', () => {
    const scripts = pagePolicy('abc', false)
      .split('; ')
      .find((rule) => rule.startsWith('script-src'));
    expect(scripts).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
  });
});
