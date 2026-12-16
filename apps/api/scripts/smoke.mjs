import 'dotenv/config';

const configuredOrigin =
  process.env.API_URL ?? 'http://localhost:3001';
const origin = configuredOrigin
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
const baseUrl = `${origin}/api`;
const email = process.env.SEED_ADMIN_EMAIL;
const password = process.env.SEED_ADMIN_PASSWORD;

if (!email || !password) {
  process.stderr.write(
    'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required for the smoke test.\n',
  );
  process.exit(1);
}

const healthResponse = await fetch(`${baseUrl}/health`);
process.stdout.write(`health=${healthResponse.status}\n`);
if (!healthResponse.ok) {
  process.exit(1);
}

const loginResponse = await fetch(`${baseUrl}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
process.stdout.write(`login=${loginResponse.status}\n`);
if (!loginResponse.ok) {
  process.exit(1);
}

const { accessToken } = await loginResponse.json();

const dashboardResponse = await fetch(
  `${baseUrl}/attendance/dashboard`,
  {
    headers: { Authorization: `Bearer ${accessToken}` },
  },
);
process.stdout.write(`dashboard=${dashboardResponse.status}\n`);
if (!dashboardResponse.ok) {
  process.exit(1);
}

const dashboard = await dashboardResponse.json();
process.stdout.write(
  `employees=${dashboard.totalEmployees} rows=${dashboard.rows.length} present=${dashboard.present} late=${dashboard.late}\n`,
);
