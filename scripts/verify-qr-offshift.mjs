import 'dotenv/config';
import { requireEnv } from './lib/environment.mjs';
import { randomUUID } from 'node:crypto';

const API_URL = (process.env.API_URL ?? 'http://localhost:3001')
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

const EMPLOYEE_EMAIL = 'employee.demo@example.test';
const EMPLOYEE_PASSWORD = requireEnv('DEMO_EMPLOYEE_PASSWORD');
const BRANCH_ID = '00000000-0000-0000-0000-000000000101';

async function call(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      `${method} ${path} -> ${response.status}: ${
        payload?.message ?? 'request failed'
      }`,
    );
  }

  return payload;
}

async function login(email, password) {
  return call('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  throw new Error(
    'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required in .env',
  );
}

const admin = await login(adminEmail, adminPassword);
const employee = await login(EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD);

const code = await call(`/api/qr-codes/${BRANCH_ID}/refresh`, {
  method: 'POST',
  token: admin.accessToken,
});

if (!code.token) {
  throw new Error('QR refresh did not return a signed token');
}

const scan = await call('/api/attendance/qr/scan', {
  method: 'POST',
  token: employee.accessToken,
  body: {
    token: code.token,
    clientRequestId: randomUUID(),
  },
});

const today = await call('/api/me/attendance/today', {
  token: employee.accessToken,
});

const history = await call('/api/qr-scans?page=1&pageSize=5', {
  token: admin.accessToken,
});

const latest = history.items?.[0] ?? null;
const summary = {
  scanResult: scan.result,
  scanAction: scan.action,
  scanEventId: scan.eventId,
  todayStatus: today.status,
  todayCheckIn: today.checkInAt,
  todayCheckOut: today.checkOutAt,
  latestScanResult: latest?.result ?? null,
  latestScanAction: latest?.action ?? null,
  latestScanEventId: latest?.eventId ?? null,
  offShiftRejected:
    scan.result === 'off_shift' &&
    scan.action === null &&
    scan.eventId === null,
};

console.log(JSON.stringify(summary, null, 2));

if (!summary.offShiftRejected) {
  process.exitCode = 2;
}
