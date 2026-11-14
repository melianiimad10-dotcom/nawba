import 'dotenv/config';

const API_URL = (
  process.env.API_URL ?? 'http://localhost:3001'
)
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
const WEB_URL = (
  process.env.WEB_APP_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '');

async function login(email, password) {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      `Login failed with ${response.status}: ${
        payload?.message ?? 'unknown error'
      }`,
    );
  }

  return payload.accessToken;
}

const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  throw new Error(
    'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required in .env',
  );
}

const token = await login(adminEmail, adminPassword);
const cookie = `workforce_token=${token}`;
const pages = [
  '/dashboard',
  '/me',
  '/shifts',
  '/qr',
  '/scan',
  '/reports',
  '/requests',
  '/employees',
  '/users',
  '/offline',
  '/manifest.webmanifest',
  '/sw.js',
];

const results = [];

for (const page of pages) {
  const response = await fetch(`${WEB_URL}${page}`, {
    headers: { Cookie: cookie },
    redirect: 'manual',
  });

  results.push({ page, status: response.status });
}

console.log(JSON.stringify(results, null, 2));

if (results.some((result) => result.status >= 500)) {
  process.exitCode = 2;
}

if (results.some((result) => result.status === 307)) {
  process.exitCode = 3;
}
