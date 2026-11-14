export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');

  if (site && site !== 'same-origin' && site !== 'none') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }

  const host = request.headers.get('host');
  if (!host) {
    return false;
  }

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
