export type QrTokenParseResult =
  | { ok: true; token: string }
  | { ok: false; reason: 'empty' | 'malformed' };

const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/**
 * Extracts the signed attendance token from whatever a QR decoder returns.
 * The branch QR encodes either the raw token or the `/scan#token=...` link,
 * but users may also paste the full link or a relative fragment.
 */
export function extractQrToken(raw: string): QrTokenParseResult {
  const value = raw.trim();

  if (!value) {
    return { ok: false, reason: 'empty' };
  }

  const embedded = /(?:[#?&])token=([^&#]+)/.exec(value)?.[1];
  let token = value;

  if (embedded !== undefined) {
    try {
      token = decodeURIComponent(embedded);
    } catch {
      token = embedded;
    }
  }

  token = token.trim();

  if (token.length < 20 || token.length > 4096) {
    return { ok: false, reason: 'malformed' };
  }

  if (!TOKEN_PATTERN.test(token)) {
    return { ok: false, reason: 'malformed' };
  }

  return { ok: true, token };
}
