import config from '../next.config';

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
    expect(
      headers?.find((header) => header.key === 'Content-Security-Policy')
        ?.value,
    ).toContain("object-src 'none'");
  });
});
