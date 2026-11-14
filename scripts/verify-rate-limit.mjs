import 'dotenv/config';

const API_URL = (
  process.env.API_URL ?? 'http://localhost:3001'
)
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

const statuses = [];
let retryAfterSeconds = null;

for (let attempt = 0; attempt < 12; attempt += 1) {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `rate-limit-${attempt}@example.test`,
      password: 'not-the-password',
    }),
  });

  statuses.push(response.status);

  if (response.status === 429) {
    const body = await response.json().catch(() => null);
    retryAfterSeconds = body?.retryAfterSeconds ?? null;
    break;
  }
}

const rateLimited = statuses.includes(429);

console.log(
  JSON.stringify(
    {
      statuses,
      rateLimited,
      retryAfterSeconds,
    },
    null,
    2,
  ),
);

if (!rateLimited) {
  process.exitCode = 2;
}
