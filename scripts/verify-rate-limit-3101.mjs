import 'dotenv/config';
import { randomUUID } from 'node:crypto';

const API_URL = 'http://localhost:3101';
const statuses = [];
let retryAfterSeconds = null;

async function attempt(index) {
  if (index >= 12) return;
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `rate-limit-3101-${index}@example.test`,
      password: randomUUID(),
    }),
  });

  statuses.push(response.status);

  if (response.status === 429) {
    const body = await response.json().catch(() => null);
    retryAfterSeconds = body?.retryAfterSeconds ?? null;
    return;
  }
  await attempt(index + 1);
}

await attempt(0);

const rateLimited = statuses.includes(429);

process.stdout.write(
  `${JSON.stringify(
    {
      statuses,
      rateLimited,
      retryAfterSeconds,
    },
    null,
    2,
  )}\n`,
);

if (!rateLimited) {
  process.exitCode = 2;
}
