import { randomBytes } from 'node:crypto';

async function attemptLogin(apiUrl, attempt) {
  return fetch(`${apiUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `rate-limit-${attempt}@example.test`,
      password: randomBytes(24).toString('base64url'),
    }),
    signal: AbortSignal.timeout(10_000),
  });
}

/** Sequential attempts are intentional: this test measures the lockout boundary. */
export async function verifyRateLimit(apiUrl) {
  const statuses = [];
  let retryAfterSeconds = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await attemptLogin(apiUrl, attempt);
    statuses.push(response.status);
    const body = await response.json().catch(() => null);
    if (response.status === 429) {
      retryAfterSeconds = body?.retryAfterSeconds ?? null;
      break;
    }
  }
  const rateLimited = statuses.includes(429);
  process.stdout.write(
    `${JSON.stringify({ statuses, rateLimited, retryAfterSeconds }, null, 2)}\n`,
  );
  if (!rateLimited) process.exitCode = 2;
}
