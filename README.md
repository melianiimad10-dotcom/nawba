# Nawba

[Open Nawba](https://nawba.wasmer.app/login) · [GitHub](https://github.com/melianiimad10-dotcom/nawba)

Nawba — attendance, scheduling and payroll for multi-branch teams, with an architecture intended to remain modular and SaaS-ready.

## Current implementation

- npm workspaces monorepo: `apps/api`, `apps/web`, `packages/shared`, `prisma/`.
- Dark technical console UI: graphite surfaces, electric-cyan accents,
  Space Grotesk/IBM Plex Mono, dense operational tables, and a dark PWA shell.
- NestJS API with JWT authentication, RBAC guards, and organization/branch scoping.
- Attendance engine:
  - Shifts, shift assignments, and immutable attendance events.
  - Timezone-aware daily calculations for presence, breaks, temporary exits, lateness, early leave, missing checkout, and overnight shifts.
  - Derived attendance sessions and dashboard KPIs.
- Authenticated Next.js app:
  - HttpOnly cookie session backed by the API JWT.
  - Dashboard with live KPIs and attendance table.
  - Employees list and creation form.
  - Attendance event recording.
  - Branch overview.
  - Account-management UI for administrators (`/users`) with account
    creation, role replacement, activation/deactivation, and reset tokens.
  - Employee self-service (`/me`) with profile, attendance actions,
    history and statistics, leave, overtime, and notifications.
  - Manager approvals (`/requests`) for attendance corrections, leave,
    and overtime.
  - Attendance reports (`/reports`) with CSV and Excel-compatible exports.
  - Branch QR attendance with signed short-lived tokens, scan audit,
    replay/duplicate protection, admin code management (`/qr`), and an
    employee scan flow (`/scan`) with camera scanning on explicit click,
    manual token fallback, and localized camera error handling.
  - Camera scanning uses the native `BarcodeDetector` when available and
    lazily loads `jsqr` otherwise; no video is recorded or uploaded.
  - Installable PWA shell with a service worker, offline fallback page,
    and an offline attendance queue that retries without duplicate
    events.
  - Paginated employee directory, tenant-bound role assignments, session
    revocation on logout, readiness probe, and security headers.
  - Account lifecycle: admin-created users, employee linking, role
    replacement, activation/deactivation, login lockout, and single-use
    password-reset tokens.
  - Arabic, French, and English UI with RTL/LTR, locale persistence, and
    loading, empty, error, and success states.
- Prisma/PostgreSQL schema and migrations for organizations, branches,
  departments, users, roles, permissions, employees, shifts,
  assignments, attendance events/sessions, audit logs, corrections,
  leave, overtime, notifications, and QR attendance.
- Demo seed: 2 branches, 3 departments, 7 employees (including the demo
  account), 2 shifts, assignments, and attendance history.

## Repository structure

```text
apps/
  api/                 NestJS API, tests, and API-specific scripts
  web/                 Next.js application, routes, and UI components
packages/
  shared/              Shared TypeScript schemas and types
prisma/                Database schema and versioned migrations
docs/                  Product, architecture, operations, and reports
scripts/               Repository-level development and verification tools
```

Keep application code inside its workspace, shared contracts in
`packages/shared`, and repository-wide scripts in `scripts/`. See
[`docs/README.md`](docs/README.md) for the documentation index.

## Project documents

- `docs/PRD.md` — Product Requirements Document (source of requirements).
- `CLAUDE.md` — Persistent instructions for Claude Code.
- `docs/ARCHITECTURE.md` — Architecture decisions and data flow.
- `docs/DATABASE.md` — Database design and migrations.
- `docs/API.md` — API conventions and endpoints.
- `docs/SECURITY.md` — Authentication, authorization, privacy, and security.
- `docs/ROADMAP.md` — Delivery phases.
- `docs/CLOUD_DEPLOYMENT.md` — Render deployment proposal, variables, bootstrap, and cost.
- `docs/VERCEL_DEPLOYMENT.md` — Vercel frontend deployment, project settings, and blockers.
- `TASKS.md` — Work tracking.
- `CHANGELOG.md` — Verified project changes.
- `PROGRESS.md` — Current implementation progress.

## Getting started

1. Open this folder in Visual Studio Code.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set local development values,
   including `DATABASE_URL`, `JWT_SECRET` (32+ characters),
   `SEED_ADMIN_PASSWORD`, and `SEED_EMPLOYEE_PASSWORD` (12+ characters each).
4. Start PostgreSQL (Docker example below).
5. Run `npm run prisma:generate`.
6. Run `npm run prisma:migrate`.
7. Set `ALLOW_DEMO_SEED=true` in `.env`, then run `npm run prisma:seed`.
   The seed refuses production or an unset flag.
8. Run `npm run dev`.

> `JWT_SECRET` must be a strong, non-placeholder value of at least 32
> characters. After copying `.env.example`, run `npm run rotate:jwt` once.

The API runs at `http://localhost:3001/api` and the web app at
`http://localhost:3000`.

### Local PostgreSQL with Docker

```bash
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
docker run --name workforce-postgres \
  -e POSTGRES_USER=workforce \
  -e POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  -e POSTGRES_DB=workforce \
  -p 5432:5432 -d postgres:16
```

Then set `DATABASE_URL` in `.env` to match these values. These are local
development credentials only; never reuse them in production.

### Demo login

Use `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from your local `.env`.
The login page only prefills the example email; it never contains a real
password.

The seed creates the employee demo account:

- Email: `employee.demo@example.test`
- Password: the `SEED_EMPLOYEE_PASSWORD` value from your `.env`
- Role: `employee` only
- Employee: `SM-007`, Algiers branch

See `docs/DEMO_ACCOUNTS.md` for the reset procedure and test scenarios.

If `SEED_EMPLOYEE_PASSWORD` is set, the seed also creates
`SEED_EMPLOYEE_EMAIL` linked to the first demo employee.

## Verification

```bash
npm run build
npm test
npm run typecheck
```

### Demo integration test

```bash
npm run test:integration
```

Requires the local demo stack (`scripts/start-demo.ps1`), with
`SEED_EMPLOYEE_PASSWORD` set in `.env`.

### Runtime verification scripts

```bash
npm run verify:qr
npm run verify:rate
```

`verify:qr` checks that an off-shift QR scan is rejected without creating
an event. `verify:rate` sends bad login attempts and expects a `429` from
a rate-limited API build.

### API smoke test

```bash
# Terminal 1: start the built API on port 3101 using .env
powershell -NoProfile -ExecutionPolicy Bypass -File apps/api/scripts/start-smoke.ps1

# Terminal 2: check health, login, and the dashboard
$env:API_URL = "http://localhost:3101"
npm run smoke:api
```

The smoke script reads seed credentials from `.env` and prints only status
codes and counts; it never prints the password or token.

Verified in this slice:

- `npx prisma generate` — passed (Prisma Client v6.19.3).
- `npx tsc -p packages/shared/tsconfig.json` — passed.
- `npx tsc -p apps/api/tsconfig.build.json` — passed.
- API tests — **26 suites, 216 tests passed** in the default suite, plus
  **10 demo integration tests**, for **27 suites, 226 tests** combined,
  covering attendance calculations, authorization, account lifecycle,
  workforce workflows, employee management, shift management,
  branch/department editing, login rate limiting, reports, audit, and QR
  attendance.
- `npx tsc --noEmit -p apps/api/tsconfig.json` — passed.
- `npm run build -w @nawba/web` — passed; **44 route entries (35
  static pages)**, including `/shifts`, `/offline`,
  `/manifest.webmanifest`, `/qr`, and `/scan`.
- `npx tsc --noEmit -p apps/web/tsconfig.json` — passed.
- All seven migrations applied; `npx prisma migrate status` reports the
  schema is up to date.
- Migrations `0005_workforce_workflows` and `0006_qr_attendance` verified
  in the demo database, including immutability triggers.
- Demo seed executed with `ALLOW_DEMO_SEED=true`: 7 employees and
  idempotent attendance history (136 events).
- Demo login/profile/authorization — verified through
  `npm run test:integration` (8 tests).
- Browser UI runtime verification — verified: authenticated page smoke
  returned 200 for 12 pages.

## Aperçu

Tableau de bord opérationnel (KPI et présence), gestion des employés,
pointage QR avec scan caméra, workflow de congés et exports CSV/Excel. Les
détails visuels sont documentés dans `docs/UI_DESIGN_SYSTEM.md`.

## Auteurs

- Développement : équipe Nawba.
- Client initial : Solution Maxi.
- Licence : MIT (voir `LICENSE`).

## Important

The open decisions in the PRD are not finalized. Do not assume production
choices such as attendance hardware, hosting, payroll rules, or retention
policies.

### Audit checks

Use Node 24 and run `npm ci` at the repository root, then `npm run prisma:generate`.
The root lock resolves all workspaces for CI and production. The locks under
`apps/api`, `apps/web` and `packages/shared` record independent resolutions
for tooling that inspects each manifest separately. After changing dependencies,
refresh the root lock first and run `npm install --prefix <workspace> --workspaces=false --package-lock-only --ignore-scripts`
for each affected workspace. Keep the local shared package in its relative location.

After `npm run build`, start the web server with `npm run start -w @nawba/web`.
Run `node scripts/verify-login.mjs` from the root in another terminal.
Set `WEB_APP_URL` to the deployed origin to repeat the HTML check after release.
A local result does not measure hosting startup or public network latency.
