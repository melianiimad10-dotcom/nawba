/**
 * Prefer browser fetch metadata to reject cross-site requests early.
 * When Origin is absent, require an explicit same-origin signal.
 * A configured public origin avoids relying on a rewritten proxy host.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');

  if (site && site !== 'same-origin' && site !== 'none') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    return site === 'same-origin';
  }

  const publicOrigin = process.env.WEB_PUBLIC_ORIGIN;
  if (publicOrigin) {
    return origin === publicOrigin;
  }

  const host = request.headers.get('host');
  if (!host) {
    return false;
  }

  // Production proxies terminate TLS before forwarding to Next.js.
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
  const protocol = process.env.NODE_ENV === 'production' && !loopback
    ? 'https:'
    : new URL(request.url).protocol;
  return origin === `${protocol}//${host.toLowerCase()}`;
}
