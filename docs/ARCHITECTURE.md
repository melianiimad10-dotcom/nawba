# Architecture

Status: Foundation, attendance engine, workforce workflows, QR attendance
backend, camera QR scanning, and authenticated UI implemented.

## Monorepo

- `apps/api` — NestJS REST API.
- `apps/web` — Next.js App Router dashboard.
- `packages/shared` — Zod schemas and shared TypeScript types.
- `prisma/` — PostgreSQL schema and migrations.

## API

- Global prefix `/api`.
- `ConfigModule` loads `.env`; `PrismaModule` is global.
- `AuthModule` provides JWT authentication and is global.
- `JwtAuthGuard` verifies Bearer tokens; `RolesGuard` enforces role metadata.
- Organization/branch scoping is enforced in services with
  `assertOrganizationAccess`, `assertBranchAccess`, and
  `canAccessAllBranches`.
- `ZodValidationPipe` validates request bodies and query objects.
- `SelfServiceModule` serves `/me` profile and own attendance.
- `CorrectionsModule`, `LeaveModule`, `OvertimeModule`, and
  `NotificationsModule` implement request/approval workflows.
- `ReportsModule` produces permission-scoped attendance reports with CSV
  and SpreadsheetML exports.
- `AuditModule` writes sensitive-action audit rows.
- `QrModule` issues signed branch QR tokens and records scan attempts.
- `ShiftsModule` manages shift definitions and effective-dated employee
  assignments with branch scoping and audit.

## Attendance flow

1. A kiosk, manager, or web action creates an immutable
   `attendance_events` row.
2. The attendance service resolves the applicable shift assignment and
   shift window in the organization timezone.
3. `calculateAttendance` computes check-in/out, breaks, temporary exits,
   worked minutes, lateness, early leave, and status.
4. `attendance_sessions` can be upserted by
   `POST /api/attendance/recalculate`.
5. `GET /api/attendance/dashboard` recomputes the day from source events
   for a live, reproducible dashboard without requiring a batch job.
6. QR scans verify an HMAC-signed branch token, resolve the assigned
   shift and its attendance event window (shift start minus 120 minutes
   to shift end plus 240 minutes), reject off-shift scans as `off_shift`,
   resolve the next action from events inside that window, create an
   immutable `source=qr` event, and recalculate the derived session.
7. The employee `/scan` UI can capture the branch QR with the camera or
   accept a pasted token; both paths use the same scan endpoint and the
   same retry-safe client request id.

## Attendance proof

PostgreSQL appends a hash-chain entry for each attendance event, whichever
module wrote it. The `ledger` API module recomputes the chain, compares each
entry with the live event, and signs receipts with Ed25519. Receipts are
verified without the server by `scripts/verify-receipt.mjs` or
`apps/web/public/verify-receipt.html`. See
[ATTENDANCE_LEDGER.md](ATTENDANCE_LEDGER.md).

## Cameras

Video never goes through the API or the web server. The browser exchanges WebRTC
directly with MediaMTX, reached under `/media` through Caddy. The API issues the
tokens, answers the video server's authorization requests, and keeps the register
of viewings. An IP camera is only opened while somebody watches it. For local
development, `MEDIA_DEV_ORIGIN` makes Next.js forward `/media`.

## Payroll engine

Rules are data in `packages/shared/src/payroll/rules`. The engine next to
them is pure and shared: the API uses it to compute a payslip, and the browser
uses it to explain and recompute the stored snapshot. A snapshot keeps the
identifier of the rules that produced it and is never rewritten. See
[PAYROLL_RULES.md](PAYROLL_RULES.md).

## Web

- Server components call the API directly with the session token.
- `POST /api/auth/login` in Next.js exchanges credentials with the Nest API
  and stores the JWT in an HttpOnly, SameSite=Lax cookie.
- Route handlers proxy employee creation and attendance event recording so
  the browser never reads the JWT.
- The app shell covers dashboard, attendance, branches, employees, users,
  `/me`, `/requests`, `/reports`, `/qr`, and `/scan`, with loading, empty,
  error, and success states.
- `/scan` requests the camera only after an explicit click. The client
  uses the native `BarcodeDetector` when available and lazily imports
  `jsqr` for other browsers, extracts the signed branch token from the
  decoded value, submits it with a retry-safe client request id, and stops
  all media tracks on close, unmount, tab hide, or successful decode.
  Manual token entry remains the fallback.
- The interface is Arabic RTL and uses the organization timezone for
  displayed times.

## Next steps

- QR administration and employee scan UI.
- Shift CRUD, branch/department edit, and employee transfer/status UI.
- PWA/offline synchronization.
- Rate limiting, MFA, refresh-token rotation, and monitoring.
