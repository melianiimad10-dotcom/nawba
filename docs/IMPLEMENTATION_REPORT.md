# Implementation Report

Date: 2026-11-09

## Already implemented before this task

- NestJS API with JWT auth, bcrypt, default-deny RBAC, organization/branch
  scoping, Zod validation, health endpoints.
- Prisma/PostgreSQL schema with organizations, branches, departments,
  users, roles, employees, shifts, attendance events/sessions, audit logs.
- Immutable attendance event model and timezone-aware calculations.
- Account lifecycle backend: users module, activation/deactivation,
  role replacement, login lockout, single-use password-reset tokens.
- Authenticated Next.js app with dashboard, attendance, employees,
  branches, users, AR/FR/EN dictionaries, RTL/LTR, language switcher.
- Tenant-bound role assignments and `tokenVersion` session revocation.
- Security headers, fail-closed CORS, production-safe demo seed,
  readiness probe.

## Missing and now implemented in this task

### Employee self-service

- `GET/PATCH /api/me/profile` for the employee's own profile and permitted
  edits (phone, address, emergency contact).
- `GET /api/me/attendance`, `/api/me/attendance/today`, and
  `/api/me/attendance/stats`.
- `POST /api/me/attendance/events` for check-in, check-out, break,
  temporary exit, and return, with duplicate/invalid-sequence rejection.
- `/me` UI with profile, today's status, attendance actions, recent
  history, statistics, leave, overtime, and notifications.

### Attendance corrections

- `attendance_adjustments` model and migration.
- Employee submission and manager approval/rejection API.
- Approval creates a new manual attendance event; the original event is
  never modified.
- Audit rows for submission and decisions; notifications to managers and
  the employee.
- `/requests` approval UI.

### Leave management

- `leave_types`, `leave_balances`, `leave_requests` models.
- Leave type administration, employee requests, overlap and balance
  checks, manager approval/rejection, and history.
- Audit and notification writes.
- UI for balances, requests, and approvals.

### Overtime management

- `overtime_requests` model and migration.
- Employee request, manager approval/rejection, history, and duplicate
  date prevention.
- Audit and notification writes.
- UI for requesting and reviewing overtime.

### Notifications

- `notifications` model with unread count, list, mark-one-read, and
  mark-all-read endpoints.
- Notifications for leave, overtime, and attendance-correction decisions.
- Unread notification section on `/me`.

### Reports and exports

- `GET /api/reports/attendance` with date range, branch/employee filters,
  permission scoping, totals, and CSV/Excel-compatible export.
- `/reports` UI with filters, totals, table, CSV, and Excel-compatible
  export links.
- Excel output uses SpreadsheetML (`.xls`) to avoid a new dependency.

### Audit and database integrity

- `AuditService` plus audit rows for profile edits, corrections, leave,
  overtime, and decisions.
- Audit enrichment fields: branch, actor role, reason, before/after.
- Migration `0005_workforce_workflows` adds database triggers that reject
  UPDATE/DELETE on `attendance_events` and `audit_logs`.
- Employee profile fields: address and emergency contact.

### Branch QR attendance backend

- `attendance_qr_codes`, `attendance_qr_tokens`, and `attendance_qr_scans`
  models and migration `0006_qr_attendance`.
- HMAC-SHA256 signed short-lived tokens; only the token id and expiry are
  stored.
- Admin refresh/disable endpoints with token supersession.
- Employee scan endpoint with replay, expiry, disabled-code, wrong-branch,
  duplicate, and invalid-sequence rejection.
- Successful scans create immutable `source=qr` events and recalculate
  sessions; every scan attempt is audited.
- Client request IDs make retries idempotent.
- See `packages/shared/src/schemas/qr.ts` and `docs/API.md`.

### QR attendance UI

- `/qr` branch code management with refresh, disable, SVG display, and
  scan history.
- `/scan` employee scan flow with token detection from the URL hash,
  retry-safe client request IDs, and localized result messages.
- QR API proxies and AR/FR/EN messages.

### Branch, department, and employee administration

- Audited `PATCH /api/branches/:id` and `PATCH /api/departments/:id` with
  organization/branch scoping.
- `/branches` now supports inline branch editing and department
  create/edit.
- Employee profile editing, branch/department transfer, and
  active/suspended/terminated status actions.
- Suspension and termination revoke linked account sessions; employee
  records are never hard-deleted.

### Demo employee account

- Seed creates `employee.demo@example.test` with the password from
  `SEED_EMPLOYEE_PASSWORD`.
- Account is linked to `SM-007` in the Algiers branch, employee role only.
- Existing account is reset idempotently (password, employee link, branch,
  active status, lockout, token version, roles).
- Demo seed adds historical attendance events.
- See `docs/DEMO_ACCOUNTS.md`.

## Database migrations

- `0003_session_and_tenant_roles` — applied and verified.
- `0004_account_lifecycle` — applied and verified.
- `0005_workforce_workflows` — applied and verified in the demo database;
  tables, foreign keys, indexes, and immutability triggers confirmed.
- `0006_qr_attendance` — applied and verified in the demo database.
- `0007_qr_off_shift_result` — applied and verified in the demo database.
- `npx prisma migrate status` reports the database schema is up to date.

## Verification status

Verified on 2026-11-09:

- `npx prisma generate` passed (Prisma Client v6.19.3).
- `npx prisma migrate status` reports the database schema is up to date;
  all seven migrations are applied.
- Migration 0005, 0006, and 0007 tables, foreign keys, indexes, triggers,
  and enum values verified directly in PostgreSQL.
- Database counts: 137 attendance events, 7 employees, 2 users, 2 QR
  scans, 6 audit logs.
- Local backup/restore drill passed: dump restored to
  a temporary restore database, row counts matched the live database, and the
  restore database was dropped.
- `npx tsc -p packages/shared/tsconfig.json` passed.
- `npx tsc -p apps/api/tsconfig.build.json` passed.
- API tests: **26 suites, 216 tests passed** in the default suite and
  **10 demo integration tests**, for **27 suites, 226 tests** combined.
- `npx tsc --noEmit -p apps/api/tsconfig.json` passed.
- Web typecheck passed.
- Web production build passed with **44 route entries (35 static
  pages)**.
- Authenticated page smoke passed for 12 pages, all HTTP 200.
- Demo seed executed with `ALLOW_DEMO_SEED=true`: 7 demo employees and
  idempotent attendance history.

Remaining:

- Production backup/restore drill (the local drill is complete).
- IP-based login rate limiting and optional MFA decision.
- Email/SMS notifications and file uploads.
- PWA offline interaction should be rechecked in a real browser.
- Production deployment is not authorized.

## Demo login

- URL: `http://localhost:3002` when using `scripts/start-demo.ps1`.
- Employee: `employee.demo@example.test` / password from `SEED_EMPLOYEE_PASSWORD`.
- Administrator: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`
  (never printed by the seed).
