# API Documentation

Base URL: `http://localhost:3001/api`

All protected endpoints require `Authorization: Bearer <token>`.

## Health

`GET /health` — public liveness probe. Returns status, service, version,
and timestamp.

`GET /health/ready` — public readiness probe. Verifies PostgreSQL
connectivity and returns `503` when the database is unavailable.

## Auth

`POST /auth/login` — body `{ email, password }`. Email is normalized to
lowercase before lookup. Returns `{ accessToken, user }`. Users with no
role in their organization are rejected.

`GET /auth/me` — Bearer token. Returns the authenticated user, including
organization, branch, employee ID (when linked), roles, and organization
timezone.

`POST /auth/logout` — Bearer token. Revokes the session of
this device. A token without a session revokes every token of the account.

`POST /auth/login` also accepts `code`. With a second factor enabled, a missing
code returns 401 `mfa_required`, and a wrong or reused one 401 `mfa_invalid`.

`POST /attendance/events` always records the source as `manual`, and refuses a
time more than five minutes ahead. Branch managers and HR cannot type their own
punch (403): they scan, or ask for a correction that somebody else decides.

`GET /auth/security` — Bearer token. Second-factor state, recovery codes left,
and signed-in devices of the caller.

`POST /auth/security/mfa/setup` `{ password }`, `/mfa/enable` `{ code }`,
`/mfa/disable` `{ password, code }`. `enable` returns the recovery codes once.

`DELETE /auth/security/sessions` signs out the other devices, and
`/sessions/:id` one of them.

`GET /system/status` — `super_admin`. State of the application, database, video
server, and automatic backup.

`POST /auth/change-password` — Bearer token. Body
`{ currentPassword, newPassword }`. New passwords must be 12–128
characters. Revokes existing sessions by incrementing `tokenVersion`.

`POST /auth/password-reset/confirm` — public. Body
`{ token, newPassword }`. Consumes an admin-issued single-use reset token
and revokes existing sessions.

## Users

All user-management routes require `super_admin` or `company_admin`.
Responses never include password hashes. `company_admin` is limited to its
own organization; `super_admin` may select an organization.

`GET /users?organizationId=<uuid>&branchId=<uuid>&status=<active|inactive>&search=<text>&page=1&pageSize=20`
— returns `{ items, total, page, pageSize }` with roles, branch, employee
link, status, and last login time.

`GET /users/:id` — returns one user within the caller's organization.

`POST /users` — body
`{ organizationId?, branchId?, employeeId?, email, password?, fullName,
roleNames }`. If `password` is omitted, a temporary password is generated
and returned once. `super_admin` assignment requires a global caller.

`PATCH /users/:id` — body `{ fullName?, branchId?, employeeId? }`. Links
or unlinks an employee and validates branch/organization ownership.

`POST /users/:id/activate` — reactivates an account and clears lockout.

`POST /users/:id/deactivate` — deactivates an account and increments
`tokenVersion` to revoke sessions. Self-deactivation is denied.

`PUT /users/:id/roles` — body `{ roleNames }`. Replaces tenant-bound role
assignments. Self-role changes are denied.

`POST /users/:id/password-reset` — returns a one-time reset token and
expiry. The token is shown once; the administrator delivers it out of
band until an email provider is configured.

## Organizations

`POST /organizations` — `super_admin`. Body `{ name, timezone?, language? }`.

`GET /organizations` — `super_admin`.

`GET /organizations/:id` — `super_admin`, `company_admin`,
`branch_manager`, `hr_manager`, or `accountant`. Branch managers receive
only their own branch; organization/global roles receive the
organization's branches. Employees are excluded.

## Branches

`POST /branches` — `super_admin` or `company_admin`. Body
`{ organizationId, name, address? }`.

`GET /branches?organizationId=<uuid>` — authenticated; defaults to the
user's organization and is branch-scoped for non-wide roles.

`GET /branches/:id` — authenticated; branch-scoped.

`PATCH /branches/:id` — `super_admin` or `company_admin`. Body
`{ name?, address? }`; `address: null` clears it.

## Departments

`POST /departments` — `super_admin`, `company_admin`, or `branch_manager`.
Body `{ organizationId, branchId, name }`.

`GET /departments?branchId=<uuid>` — authenticated; branch-scoped.

`GET /departments/:id` — authenticated; branch-scoped.

`PATCH /departments/:id` — `super_admin`, `company_admin`, or
`branch_manager`. Body `{ name? }`; branch managers are limited to their
own branch.

## Employees

`POST /employees` — `super_admin`, `company_admin`, `branch_manager`, or
`hr_manager`. Body
`{ organizationId, branchId, departmentId?, employeeNumber, fullName,
email?, phone?, jobTitle?, employmentType?, startDate }`.

`GET /employees?branchId=<uuid>&departmentId=<uuid>&status=<status>&search=<text>&page=1&pageSize=25`
— directory roles only. Returns
`{ items, total, page, pageSize }`. `pageSize` is capped at 100.
Organization-wide roles see the organization; branch-scoped roles see
their branch. The response uses an explicit employee DTO.

`GET /employees/:id` — authenticated; self, branch, organization, or
global scope is enforced server-side.

`PATCH /employees/:id` — manager, HR, or administrator roles. Body
`{ fullName?, email?, phone?, jobTitle?, employmentType?, startDate? }`.
Nullable profile fields can be cleared with `null`.

`POST /employees/:id/transfer` — manager, HR, or administrator roles.
Body `{ branchId, departmentId? }`. Branch managers can only transfer
within their own branch; the target department must belong to the target
branch.

`POST /employees/:id/status` — manager, HR, or administrator roles. Body
`{ status: active|suspended|terminated, reason? }`. Suspension and
termination deactivate a linked account and increment its token version,
revoking existing sessions. Employee records are never hard-deleted.

## Attendance

`POST /attendance/events` — `super_admin`, `company_admin`,
`branch_manager`, or `hr_manager`. Body
`{ employeeId, type, occurredAt?, reason? }`.
Types: `check_in`, `check_out`, `break_start`, `break_end`,
`temporary_exit`, `return`.

`GET /attendance/events?employeeId=<uuid>&from=YYYY-MM-DD&to=YYYY-MM-DD`
— authenticated; branch-scoped.

`GET /attendance/dashboard?date=YYYY-MM-DD&branchId=<uuid>` —
authenticated; returns KPIs and per-employee rows for the date.

`POST /attendance/recalculate` — manager roles. Body
`{ employeeId, date }`; upserts the derived attendance session.

## Self-service (`/me`)

All routes are authenticated and require an employee-linked account where
personal data is involved.

`GET /me/profile` — returns the account and linked employee profile.

`PATCH /me/profile` — body
`{ phone?, address?, emergencyContactName?, emergencyContactPhone? }`.
Writes an audit row with before/after values.

`GET /me/attendance?from=YYYY-MM-DD&to=YYYY-MM-DD` — own attendance days
(maximum 31 days).

`GET /me/attendance/today` — own current-day status.

`GET /me/attendance/stats?from=&to=` — own attendance totals.

`POST /me/attendance/events` — body
`{ type, occurredAt?, deviceId? }`. Types: `check_in`, `check_out`,
`break_start`, `break_end`, `temporary_exit`, `return`. Future times and
times more than 12 hours old are rejected; duplicate and invalid
sequences return `400`.

A day that is still running reads as `scheduled` before the shift starts and
`working` until it ends. These two statuses are never stored: afterwards the same
day is `absent` or `missing_checkout`.

## Action log

`GET /audit-logs?area=&action=&entityType=&entityId=&from=&to=&page=&pageSize=` —
administrators, own organization only, newest first. Read-only. Dates are days in
the time zone of the organization.

## Reminders

Every ten minutes the API writes, once per person: `attendance.missing_checkout`
to the employee and `attendance.missing_checkouts` to the managers of the branch,
four hours after the end of the shift; `hr.deadline.contract` and
`hr.deadline.document` to HR and administrators, 30 days ahead.

## First steps

`GET /organizations/setup` — administrators, own organization. Counts of places,
groups, active people, people with a current or coming schedule and shifts, and
whether anybody ever checked in.

## Attendance corrections

`POST /attendance/corrections` — employee body
`{ type, occurredAt, reason }`. A future time returns `400`.

`GET /attendance/corrections?status=&employeeId=&from=&to=&page=&pageSize=`
— self-scoped for employees, branch-scoped for branch managers, and
organization-scoped for organization roles.

`POST /attendance/corrections/:id/decision` — manager body
`{ decision, note? }`. Approval creates a new manual attendance event;
the original event is never modified. Rejections create no event. Both
decisions write audit rows and notify the employee.

## Leave

`GET /leave/types` — organization leave types.

`POST /leave/types` — `hr_manager`, `company_admin`, `super_admin`.
Body `{ code, name, paid?, accrualDays? }`.

`GET /leave/balances?employeeId=` — scoped balances with remaining days.

`GET /leave/requests?status=&employeeId=&from=&to=&page=&pageSize=` —
scoped request history.

`POST /leave/requests` — body
`{ leaveTypeId, startDate, endDate, reason }`. Overlaps, invalid ranges,
cross-tenant leave types, and insufficient balances are rejected.

`POST /leave/requests/:id/decision` — manager body
`{ decision, note? }`. Approval increments `usedDays` transactionally.

## Overtime

`GET /overtime/requests?status=&employeeId=&from=&to=&page=&pageSize=` —
scoped overtime history.

`POST /overtime/requests` — body `{ date, minutes, reason }`. Future
dates and duplicate pending/approved dates are rejected.

`POST /overtime/requests/:id/decision` — manager body
`{ decision, note? }`. Decisions write audit rows and notify the
employee.

## Notifications

`GET /notifications?unreadOnly=&page=&pageSize=` — own notifications.

`GET /notifications/unread-count` — `{ count }`.

`POST /notifications/:id/read` — marks one own notification read.

`POST /notifications/read-all` — marks all own unread notifications read.

## Reports

`GET /reports/attendance?from=&to=&branchId=&employeeId=&format=json|csv|xls`
— permission-scoped attendance report. Date ranges are limited to 92
days. CSV and SpreadsheetML (`.xls`) responses set attachment headers.

## Branch QR attendance

`GET /qr-codes` — QR administration roles. Returns the caller's
authorized branches with QR status and the current signed token/SVG when
active.

`POST /qr-codes/:branchId/refresh` — mints a new token and supersedes
open tokens.

`POST /qr-codes/:branchId/disable` — disables the branch code and
supersedes open tokens.

`GET /qr-scans?branchId=&employeeId=&from=&to=&result=&search=&page=&pageSize=`
— QR administration roles. Scan history never contains the signed token
value.

`POST /attendance/qr/scan` — employee body
`{ token, clientRequestId? }`. Results: `success`, `expired`, `replayed`,
`disabled`, `wrong_branch`, `invalid_token`, `duplicate`,
`invalid_sequence`, `off_shift`, `employee_inactive`. Successful scans
create an immutable `source=qr` attendance event; `clientRequestId` makes
retries idempotent. Scans outside the assigned shift window, including
the 120-minute early and 240-minute late attendance margins, are
rejected as `off_shift` and never produce an event. Scan links use
`WEB_APP_URL`; token lifetime is configured with `QR_TOKEN_TTL_SECONDS`
(60–3600 seconds).

## Shifts

`GET /shifts?branchId=<uuid>&employeeId=<uuid>&activeOn=YYYY-MM-DD`
— manager, HR, accountant, or administrator roles. Branch-scoped for
branch managers; employees are denied.

`POST /shifts` — manager, HR, or administrator roles. Body
`{ organizationId?, branchId, name, startMinute, endMinute, breakMinutes?,
graceMinutes?, workingDays?, overtimeEligible?, effectiveFrom,
effectiveTo? }`. Times are minutes from local midnight; an overnight
shift has `endMinute < startMinute`.

`PATCH /shifts/:id` — same roles. Optional shift fields; `effectiveTo:
null` clears the end date.

`GET /shifts/assignments?employeeId=&shiftId=&branchId=` — manager, HR,
accountant, or administrator roles; branch-scoped.

`POST /shifts/assignments` — manager, HR, or administrator roles. Body
`{ employeeId, shiftId, effectiveFrom, effectiveTo? }`. Employee and
shift must share a branch, the assignment must fall inside the shift's
effective range, and duplicate assignments are rejected.

`POST /shifts/assignments/:id/end` — ends an open assignment by setting
its effective end date; an already-ended assignment is rejected.

## Presence timeline

- `GET /attendance/presence?date=&branchId=` — same roles and scope as the
  dashboard. For each employee: planned shifts, ordered events with their
  source, and leave. Limited to 500 employees and 10,000 events; `truncated`
  says when a limit was reached.

## Attendance ledger

Every query is limited to the caller's organization, including for
`super_admin`. Format and limits: [ATTENDANCE_LEDGER.md](ATTENDANCE_LEDGER.md).

- `GET /ledger/verify` — administrators, HR managers, accountants.
  Recomputes the whole chain, compares it with the live events, and returns
  the anomalies with recorded and current values.
- `GET /ledger/checkpoint` — same roles. Signed head of the chain.
- `GET /ledger/mine?page=` — any role. The caller's own entries, each with a
  signed receipt and its current status.
- `POST /ledger/check` — any role. Checks a receipt. A receipt the caller may
  not see answers `entry_missing`.
- `GET /ledger/public-key` — no authentication. Ed25519 public key.

## Cameras

Administrators manage cameras and watch them all; a branch manager watches the
cameras of their branch. Nobody else receives video. Details and limits:
[CAMERAS.md](CAMERAS.md).

- `GET /cameras`, `POST /cameras`, `PATCH /cameras/:id`,
  `POST /cameras/:id/archive` — the address of an IP camera is never returned.
- `POST /cameras/:id/watch` — body `{ purpose }`. Writes a line in the
  register, then returns a short-lived token for the video server.
- `POST /cameras/accesses/:id/keep-alive` and `/end` — by the viewer only.
  `410` means the viewing has ended.
- `POST /cameras/:id/publish` — administrators; a phone or computer films.
- `GET /cameras/accesses` — register with names, for those who may watch.
- `GET /cameras/accesses/my-branch` — any employee: viewings of their branch,
  with the viewer's role instead of the name.

## Payroll

Accountants and administrators manage payroll. Other roles only read their own
issued payslips. Rules and limits: [PAYROLL_RULES.md](PAYROLL_RULES.md).

- `GET /payroll?month=YYYY-MM` — payslips, payable employees, and the state of
  the rules for that month. Months start at `2026-01`.
- `GET /payroll/mine` and `GET /payroll/employees/:id` — issued payslips.
- `POST /payroll/draft` — creates or replaces a draft. Paid days are counted
  by the server from the hiring date; `workRate` is 50–100 for part-time.
- `POST /payroll/:id/approve` — administrators. Returns `409` when overtime,
  employment type, or the hiring date changed since the draft.
- `POST /payroll/:id/pay` — records the payment reference.
- `GET /payroll/:id/history` — every version, its author, and its changes.

## Validation and errors

- Body and query validation uses shared Zod schemas.
- Invalid input returns `400` with `issues`.
- Missing authentication returns `401`; insufficient role or scope returns
  `403`; routes without explicit role policy are denied by default.
- Unknown roles are denied rather than assigned a guessed scope.
- Missing resources return `404`.
- Browser CORS is disabled when `CORS_ORIGIN` is unset.

## Fair rota

- `GET /shifts/fairness?branchId=` — managers. Nights, weekend days and points per
  person over 84 days.
- `GET /shifts/fairness/mine` — linked employee. Own figures and team range, no names.
- `POST /shifts/rota/preview` — managers. `{ branchId, from, weeks, needs: [{ shiftId,
  staff }] }`. Returns the plan and its digest, and writes nothing.
- `POST /shifts/rota/apply` — the same body with `digest`. Returns 409 when the plan
  is no longer the one that was read.

## File access register

- `GET /file-views/mine` — linked employee. Role, section and time, no name.
- `GET /file-views/employees/:id` — company administrators, with names.

## Holidays, absences and personal data

- `GET /holidays?year=` — everyone in the organization. `POST /holidays`
  `{ days: [{ date, name }] }` and `DELETE /holidays/:id` — administrators and HR.
- `POST /staffing/simulate` — managers. Read-only simulation of absences.
- `POST /my-data/export` `{ password, locale }` — linked employee. Own data only.
