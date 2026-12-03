# Workforce OS — Full Project Audit

Date: 2026-11-08
Scope: `apps/api`, `apps/web`, `packages/shared`, `prisma`, `docs`, tests.
Method: source review, schema review, PRD comparison, test inventory,
build/test execution, and database verification.

## Current architecture

- npm workspaces monorepo: NestJS API, Next.js App Router web, shared
  Zod/TypeScript package, Prisma/PostgreSQL.
- Authentication: JWT in an HttpOnly SameSite=Lax cookie, bcrypt hashes,
  DB-backed session/role refresh, `tokenVersion` revocation.
- Authorization: default-deny `RolesGuard`, explicit role allowlists,
  explicit scope resolver (`global`/`organization`/`branch`/`self`),
  tenant-bound `user_roles`.
- Attendance: immutable event model, shifts/assignments, timezone-aware
  calculations, derived sessions, dashboard.
- Account lifecycle: users module, activation/deactivation, role
  replacement, lockout, single-use password-reset tokens.
- UI: authenticated dashboard, attendance, employees, branches, users,
  AR/FR/EN dictionaries, RTL/LTR.

## Findings

### Critical

1. **Employee self-service is absent.** Employees cannot use `/me`, view
   their own profile, see attendance history/statistics, or check in/out.
2. **Attendance corrections are absent.** There is no request, approval,
   rejection, or adjustment record separate from the original event.
3. **Leave management is absent.** No leave types, balances, requests,
   decisions, or history.
4. **Overtime management is absent.** No request/approval/history or
   monthly summary.
5. **Notifications are absent.** No in-app notifications or unread count.
6. **Audit writes are absent.** `audit_logs` exists but no service writes
   administrative, account, approval, or correction events.
7. **Database immutability is not enforced.** Attendance events and audit
   logs are immutable only by API convention; direct SQL could rewrite
   them.
8. **Required demo employee account is absent.** The seed only creates an
   optional account when `SEED_EMPLOYEE_PASSWORD` is set, and it is not the
   required `employee.demo@example.test` account.

### High

1. No IP-based login rate limiting (per-account lockout exists).
2. No refresh-token rotation; logout revocation uses `tokenVersion`.
3. No optional MFA architecture.
4. No composite tenant foreign keys; tenant integrity is application-only.
5. Reporting/export endpoints and permission-aware exports are absent.
6. Resolved: shift CRUD/assignment API and the `/shifts` UI are
   implemented with branch isolation, audit, and tests.
7. Employee update/transfer/status/history endpoints are missing.
8. No CI, lint gate, or automated web/e2e test suite.

### Medium

1. Branch and department APIs are create/read only; no update flows.
2. No file uploads (leave attachments/document uploads).
3. No email/SMS/push delivery for notifications.
4. Leave accrual and payroll/legal rules are not configurable.
5. Accessibility gaps: field-level `aria-invalid`, focus management,
   captions, and some mixed-direction text.
6. No structured redacted logging or error correlation IDs.
7. No backup/restore drill or production runbook.
8. No PWA/offline queue or hardware attendance integration.

### Low

1. Excel export will use Excel-compatible SpreadsheetML (`.xls`) rather
   than a binary `.xlsx` writer, avoiding a new dependency.
2. Advanced charts/department comparisons remain dashboard enhancements.
3. PWA/offline synchronization remains post-MVP.
4. CCTV/payroll/AI remain explicitly out of MVP scope.

## Implementation plan

### Phase A — Schema and contracts
- Migration `0005_workforce_workflows`: employee profile fields, event
  reason/source, audit enrichment, corrections, leave, overtime,
  notifications, immutability triggers.
- Shared Zod schemas and DTOs for self-service, corrections, leave,
  overtime, notifications, reports, and audit.
- Acceptance: `prisma validate` passes; migration applies; shared package
  builds; existing tests still pass.

### Phase B — Backend workflows
- `/me` profile, own attendance, check-in/out, leave, overtime,
  corrections, notifications.
- Manager correction/leave/overtime decision endpoints.
- Audit service and writes for account, attendance, correction, leave,
  overtime, and authentication events.
- Reports with JSON/CSV/Excel-compatible output, permission-filtered.
- Acceptance: 401/403/200 matrix; employee self-scope; duplicate
  check-in/out rejected; decisions write audit + notification; tenant
  boundaries enforced.

### Phase C — Demo account
- Seed `employee.demo@example.test` / the value of `DEMO_EMPLOYEE_PASSWORD` with the
  employee role only, linked to a valid demo employee and branch.
- Idempotently reset the account if it exists; never create it in
  production.
- Add realistic attendance history and leave/overtime/correction sample
  requests.
- Acceptance: login through the real UI; employee cannot access admin
  pages/APIs; employee can check in/out, view history, request leave,
  request a correction, and view notifications.

### Phase D — UI
- `/me` profile, attendance, leave, overtime, notifications.
- `/requests` manager approval inbox.
- `/reports` permission-aware report viewer and exports.
- AR/FR/EN messages, RTL/LTR, loading/empty/error states, confirmations.
- Acceptance: web production build; all new routes translated; no dead
  controls; mobile/desktop layouts usable.

### Phase E — Verification and handover
- Unit/service tests, authorization e2e, database integration checks,
  full build/typecheck.
- `docs/IMPLEMENTATION_REPORT.md`, `docs/TESTING_REPORT.md`,
  `docs/DEMO_ACCOUNTS.md`, `docs/DEPLOYMENT_RUNBOOK.md`,
  `docs/BACKUP_RESTORE.md`, `docs/PRODUCTION_CHECKLIST.md`.
- Acceptance: documented evidence, no fabricated results, no production
  deployment without authorization.

## Decisions and assumptions

- The demo account is created only when the existing demo-seed guard is
  satisfied (`NODE_ENV !== production` and `ALLOW_DEMO_SEED=true`).
- Web self-service check-in/out uses a new `web` attendance source.
- Original attendance events remain immutable; corrections create a
  separate `attendance_adjustments` record, and approval creates a new
  event with `source=manual` and a reason.
- Audit writes are best-effort for high-volume reads and transactional
  for approval/decision workflows.
- Excel export is Excel-compatible SpreadsheetML to avoid unplanned
  dependencies.
- Leave balances use a simple yearly entitlement/used model until payroll
  and legal rules are confirmed.

## Verification baseline

- API tests already passing before this audit: 14 suites, 78 tests.
- Web production build already passing: 15 routes.
- Prisma schema valid; migrations 0001–0004 applied to the demo database.
