import 'dotenv/config';

const API_URL = (process.env.API_URL ?? 'http://localhost:3001')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
const WEB_URL = (process.env.WEB_APP_URL ?? 'http://localhost:3102')
  .trim()
  .replace(/\/+$/, '');

const REPORT_QUERY =
  '/api/reports/attendance?from=2026-11-01&to=2026-11-11';

const accounts = [
  {
    label: 'admin',
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
    ui: {
      page: [
        '/dashboard',
        '/attendance',
        '/employees',
        '/branches',
        '/users',
        '/me',
        '/requests',
        '/reports',
        '/qr',
        '/qr?result=success&page=1',
        '/shifts',
        '/scan',
        '/offline',
        '/manifest.webmanifest',
        '/sw.js',
      ],
      redirect: ['/'],
    },
    api: {
      ok: [
        '/api/employees',
        '/api/users?page=1&pageSize=10',
        '/api/branches',
        '/api/attendance/dashboard',
        REPORT_QUERY,
        '/api/attendance/corrections?status=pending',
        '/api/leave/requests?status=pending',
        '/api/overtime/requests?status=pending',
        '/api/shifts',
        '/api/qr-codes',
      ],
      forbidden: [],
    },
  },
  {
    label: 'employee',
    email:
      process.env.SEED_EMPLOYEE_EMAIL ??
      'employee.demo@example.test',
    password: process.env.SEED_EMPLOYEE_PASSWORD,
    ui: {
      page: ['/me', '/scan', '/offline'],
      redirect: [
        '/',
        '/dashboard',
        '/attendance',
        '/employees',
        '/branches',
        '/users',
        '/requests',
        '/reports',
        '/qr',
        '/shifts',
      ],
    },
    api: {
      ok: [
        '/api/attendance/dashboard',
        REPORT_QUERY,
        '/api/attendance/corrections?status=pending',
        '/api/leave/requests?status=pending',
        '/api/overtime/requests?status=pending',
      ],
      forbidden: [
        '/api/employees',
        '/api/users?page=1&pageSize=10',
        '/api/branches',
        '/api/shifts',
        '/api/qr-codes',
      ],
    },
  },
];

async function login(account) {
  if (!account.email || !account.password) {
    process.stdout.write(
      `${account.label}: skipped (credentials missing)\n`,
    );
    return null;
  }

  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: account.email,
      password: account.password,
    }),
  });

  if (!response.ok) {
    process.stdout.write(
      `${account.label}: login=${response.status}\n`,
    );
    return null;
  }

  const payload = await response.json();
  return payload.accessToken;
}

async function probePage(path, token) {
  const response = await fetch(`${WEB_URL}${path}`, {
    headers: token ? { Cookie: `workforce_token=${token}` } : {},
    redirect: 'manual',
  });
  const html = await response.text();
  const location = response.headers.get('location') ?? undefined;
  const redirectMatch = html.match(/NEXT_REDIRECT[^<]{0,240}/);
  const redirectMarker = Boolean(redirectMatch);
  const redirectPayload = redirectMatch?.[0] ?? '';
  const redirectsTo = (target) =>
    redirectMarker &&
    (redirectPayload.includes(target) || html.includes(target));
  const redirectsToDashboard = redirectsTo('/dashboard');
  const redirectsToMe = redirectsTo('/me');
  const redirectsToLogin =
    (location?.endsWith('/login') ?? false) ||
    redirectsTo('/login');

  return {
    status: response.status,
    location,
    redirectMarker,
    redirectsToDashboard,
    redirectsToMe,
    redirectsToLogin,
  };
}

async function callApi(path, token) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

function itemsOf(body) {
  if (!body) return [];
  if (Array.isArray(body)) return body;
  if (Array.isArray(body.items)) return body.items;
  if (Array.isArray(body.rows)) return body.rows;
  return [];
}

const results = [];
const failures = [];

for (const account of accounts) {
  const token = await login(account);

  if (!token) {
    results.push({
      account: account.label,
      kind: 'login',
      status: 'skipped',
    });
    continue;
  }

  for (const route of account.ui.page) {
    const probe = await probePage(route, token);
    const pass =
      probe.status === 200 && !probe.redirectMarker;
    const result = {
      account: account.label,
      kind: 'ui-page',
      route,
      expected: 'page',
      pass,
      ...probe,
    };
    results.push(result);
    if (!pass) failures.push(result);
  }

  for (const route of account.ui.redirect) {
    const probe = await probePage(route, token);
    const target =
      account.label === 'employee' &&
      (route === '/dashboard' || route === '/')
        ? '/me'
        : '/dashboard';
    const targetMatches =
      target === '/me'
        ? probe.redirectsToMe
        : probe.redirectsToDashboard;
    const pass =
      probe.status === 307
        ? probe.location?.endsWith(target) === true
        : probe.status === 200 && targetMatches;
    const result = {
      account: account.label,
      kind: 'ui-redirect',
      route,
      expected: `${target} redirect`,
      pass,
      ...probe,
    };
    results.push(result);
    if (!pass) failures.push(result);
  }

  for (const path of account.api.ok) {
    const response = await callApi(path, token);
    const result = {
      account: account.label,
      kind: 'api-ok',
      path,
      expected: 200,
      status: response.status,
      pass: response.status === 200,
    };
    results.push(result);
    if (!result.pass) failures.push(result);
  }

  for (const path of account.api.forbidden) {
    const response = await callApi(path, token);
    const result = {
      account: account.label,
      kind: 'api-forbidden',
      path,
      expected: 403,
      status: response.status,
      pass: response.status === 403,
    };
    results.push(result);
    if (!result.pass) failures.push(result);
  }

  if (account.label === 'employee') {
    const me = await callApi('/api/auth/me', token);
    const ownId = me.body?.employeeId;

    if (ownId) {
      for (const path of [
        '/api/attendance/dashboard',
        REPORT_QUERY,
        '/api/attendance/corrections?status=pending',
        '/api/leave/requests?status=pending',
        '/api/overtime/requests?status=pending',
      ]) {
        const response = await callApi(path, token);
        const items = itemsOf(response.body);
        const foreign = items.filter(
          (item) =>
            item &&
            typeof item === 'object' &&
            'employeeId' in item &&
            item.employeeId &&
            item.employeeId !== ownId,
        ).length;
        const result = {
          account: account.label,
          kind: 'api-self-scope',
          path,
          expected: 0,
          status: response.status,
          items: items.length,
          foreign,
          pass: response.status === 200 && foreign === 0,
        };
        results.push(result);
        if (!result.pass) failures.push(result);
      }
    }
  }
}

for (const route of [
  '/login',
  '/offline',
  '/manifest.webmanifest',
  '/sw.js',
]) {
  const probe = await probePage(route);
  const pass = probe.status === 200 && !probe.redirectMarker;
  const result = {
    account: 'anonymous',
    kind: 'ui-page',
    route,
    expected: 'page',
    pass,
    ...probe,
  };
  results.push(result);
  if (!pass) failures.push(result);
}

for (const route of ['/', '/dashboard', '/me']) {
  const probe = await probePage(route);
  const pass =
    probe.status === 307
      ? probe.location?.endsWith('/login') === true
      : probe.status === 200 && probe.redirectsToLogin;
  const result = {
    account: 'anonymous',
    kind: 'ui-redirect',
    route,
    expected: 'login redirect',
    pass,
    ...probe,
  };
  results.push(result);
  if (!pass) failures.push(result);
}

process.stdout.write(
  `${JSON.stringify({ results, failures }, null, 2)}\n`,
);

if (failures.length > 0) {
  process.stderr.write(`Unexpected results: ${failures.length}\n`);
  process.exitCode = 1;
}
