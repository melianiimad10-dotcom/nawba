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
  console.error(
    'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required for the smoke test.',
  );
  process.exit(1);
}

const healthResponse = await fetch(`${baseUrl}/health`);
console.log(`health=${healthResponse.status}`);
if (!healthResponse.ok) {
  process.exit(1);
}

const loginResponse = await fetch(`${baseUrl}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
console.log(`login=${loginResponse.status}`);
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
console.log(`dashboard=${dashboardResponse.status}`);
if (!dashboardResponse.ok) {
  process.exit(1);
}

const dashboard = await dashboardResponse.json();
console.log(
  `employees=${dashboard.totalEmployees} rows=${dashboard.rows.length} present=${dashboard.present} late=${dashboard.late}`,
);
