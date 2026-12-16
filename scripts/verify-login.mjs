/**
 * Measure the public HTML response against the audit threshold.
 * Run with Node 24 after starting the production web server.
 * WEB_APP_URL selects the deployment. No login credentials are needed.
 *
 * The timer includes reading the entire response. Browser painting,
 * JavaScript execution and subsequent image downloads are outside it.
 */
import assert from 'node:assert/strict';

const url = new URL('/login', process.env.WEB_APP_URL ?? 'http://localhost:3000');

/**
 * A redirect could otherwise produce a fast response from an unrelated
 * destination. Also check the form and language to catch cached error
 * pages and HTML accidentally shared between locale cookies.
 */
async function measure(locale) {
  const start = performance.now();
  const response = await fetch(url, {
    headers: { Cookie: 'workforce_locale=' + locale },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  const html = await response.text();
  const milliseconds = Math.round(performance.now() - start);
  assert.equal(response.status, 200);
  assert.ok(html.includes('lang="' + locale + '"'));
  assert.ok(html.includes('id="login-password"'));
  assert.ok(response.headers.has('content-security-policy'));
  return { locale, milliseconds, decodedBytes: Buffer.byteLength(html) };
}

// Keep the first sample separate so a slow startup remains visible.
// Sequential requests avoid measuring competition between the probes.
const first = await measure('ar');
const french = await measure('fr');
const english = await measure('en');
const repeat = await measure('ar');
const samples = [first, french, english, repeat];
console.table(samples);
if (samples.some(({ milliseconds }) => milliseconds > 3000)) {
  process.exitCode = 1;
}
