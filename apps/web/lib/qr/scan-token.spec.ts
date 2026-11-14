import { extractQrToken } from './scan-token';

const TOKEN = `${'a'.repeat(24)}.${'b'.repeat(43)}`;

describe('extractQrToken', () => {
  it('accepts a raw signed token with surrounding whitespace', () => {
    expect(extractQrToken(`  ${TOKEN}\n`)).toEqual({
      ok: true,
      token: TOKEN,
    });
  });

  it('reads the token from an absolute scan URL fragment', () => {
    expect(
      extractQrToken(`https://app.example.test/scan#token=${TOKEN}`),
    ).toEqual({ ok: true, token: TOKEN });
  });

  it('reads the token from a relative fragment or query string', () => {
    expect(extractQrToken(`#token=${TOKEN}`)).toEqual({
      ok: true,
      token: TOKEN,
    });
    expect(extractQrToken(`/scan?token=${TOKEN}&source=qr`)).toEqual({
      ok: true,
      token: TOKEN,
    });
  });

  it('decodes a URL-encoded token', () => {
    expect(extractQrToken(`#token=${encodeURIComponent(TOKEN)}`)).toEqual({
      ok: true,
      token: TOKEN,
    });
  });

  it('reports empty payloads', () => {
    expect(extractQrToken('')).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(extractQrToken('   \n')).toEqual({
      ok: false,
      reason: 'empty',
    });
  });

  it('rejects payloads that are not a signed token', () => {
    expect(extractQrToken('https://app.example.test/scan')).toEqual({
      ok: false,
      reason: 'malformed',
    });
    expect(extractQrToken('short.token')).toEqual({
      ok: false,
      reason: 'malformed',
    });
    expect(extractQrToken(`${TOKEN}.extra`)).toEqual({
      ok: false,
      reason: 'malformed',
    });
    expect(extractQrToken('not a token at all')).toEqual({
      ok: false,
      reason: 'malformed',
    });
  });
});
