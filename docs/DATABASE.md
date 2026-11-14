# Database Design

Status: Foundation and attendance schema implemented with Prisma/PostgreSQL.

## Tables

- `organizations`, `branches`, `departments`
- `users`, `roles`, `permissions`, `user_roles`, `role_permissions`
- `employees`
- `shifts`, `shift_assignments`
- `attendance_events`, `attendance_sessions`
- `audit_logs`

## Attendance model

- `attendance_events` is the immutable source of truth. It has a unique
  constraint on `(employeeId, type, occurredAt)` to make ingestion
  idempotent and safe for offline retries.
- `attendance_sessions` is derived from events plus the applicable shift.
  It is unique per employee and date and can be regenerated.
- `shifts` store start/end minutes, break minutes, grace minutes, working
  days, and effective dates. Shifts crossing midnight are supported.
- `shift_assignments` link employees to shifts for effective date ranges.

## Account linkage and sessions

- `users.employeeId` is a unique, nullable foreign key to `employees`.
- One user account can be linked to one employee record.
- `users.token_version` is incremented on logout; JWTs carrying an older
  version are rejected.
- `users.failed_login_attempts`, `users.locked_until`, `users.last_login_at`,
  and `users.password_changed_at` support login lockout and account history.
- `password_reset_tokens` stores SHA-256 token hashes with expiry and
  single-use timestamps.
- `user_roles.organizationId` is required and references `organizations`,
  so a role assignment cannot grant access outside the user's tenant.
- Migrations:
  - `prisma/migrations/0002_user_employee_link`
  - `prisma/migrations/0003_session_and_tenant_roles` — applied to the
    demo database on 2026-11-08; `token_version` and
    `user_roles.organizationId` are `NOT NULL`, with no null tenant roles
    and with the foreign key/index present.
  - `prisma/migrations/0004_account_lifecycle` — lockout fields and
    `password_reset_tokens`; applied to the demo database on 2026-11-08
    with the columns, table, foreign key, index, and Prisma migration
    record verified.

## Conventions

- UUID primary keys.
- `created_at` and `updated_at` timestamps.
- Organization and branch foreign keys with indexes.
- No hard delete of employees; status/archive will be added later.
- All timestamps stored in UTC; organization timezone defaults to
  `Africa/Algiers`.

## Migrations

- `prisma/schema.prisma` is the source of truth.
- Initial migration: `prisma/migrations/0001_init/migration.sql`.
- Account linkage: `prisma/migrations/0002_user_employee_link`.
- Session/tenant roles: `prisma/migrations/0003_session_and_tenant_roles`.
- Apply with `npm run prisma:migrate` or `npx prisma migrate deploy`.
- Workforce workflows: `prisma/migrations/0005_workforce_workflows`.
- QR attendance: `prisma/migrations/0006_qr_attendance`.
- Explicit off-shift QR result:
  `prisma/migrations/0007_qr_off_shift_result`.
- Seed with `npm run prisma:seed` only when `ALLOW_DEMO_SEED=true` and
  `NODE_ENV` is not `production`; the seed refuses otherwise.

## Workforce workflow tables

- `attendance_adjustments` — correction requests with requester/decider
  references, status, reason, and decision note. Approval creates a new
  `attendance_events` row; the original event is never modified.
- `leave_types`, `leave_requests`, `leave_balances` — yearly entitlement
  and used-day tracking with uniqueness on
  `(employeeId, leaveTypeId, year)`.
- `overtime_requests` — requested minute totals with pending/approved/
  rejected status.
- `notifications` — per-user in-app notifications with `read_at` and a
  JSON payload.
- `audit_logs` enrichment — `branchId`, `actor_role`, `reason`, `before`,
  and `after`.
- Immutability — `attendance_events` and `audit_logs` reject `UPDATE` and
  `DELETE` through database triggers.

## QR attendance tables

- `attendance_qr_codes` — one row per branch, unique by branch, with
  `active`/`disabled` status.
- `attendance_qr_tokens` — token id (`jti`), branch, organization,
  expiry, use time, and superseded time. The signed token itself is never
  stored.
- `attendance_qr_scans` — every scan attempt, including rejected ones,
  with employee, branch, token, action, result, reason, event reference,
  and optional client request id. `(employeeId, clientRequestId)` is
  unique for retry idempotency.
- QR tokens are HMAC-SHA256 signed with `QR_TOKEN_SECRET` (falling back
  to `JWT_SECRET`), both required to be at least 32 characters.
