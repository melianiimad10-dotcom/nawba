# Testing Report

Date: 2026-11-09

## Verified evidence

| Check | Result |
|---|---|
| Prisma client regeneration | Passed (Prisma Client v6.19.3) |
| Prisma migration status | Database schema is up to date; 7/7 migrations applied |
| Demo PostgreSQL readiness | Accepting connections on 55432 |
| Migration 0005 tables/FKs/indexes | Verified in PostgreSQL |
| Migration 0006 QR tables/FKs/indexes | Verified in PostgreSQL |
| Migration 0007 off_shift enum | Applied and verified |
| Attendance/audit immutability triggers | Verified in PostgreSQL |
| Database counts | 137 attendance events, 7 employees, 2 users, 2 QR scans, 6 audit logs |
| Backup/restore drill | Dump restored to `workforce_restore`; row counts matched live; restore DB dropped |
| Shared package build | Passed |
| API production compile | Passed |
| API test suite (default) | **26 suites, 216 tests passed** |
| Demo integration suite | **10 tests passed** against the demo database |
| Combined suite (default + demo integration) | **27 suites, 226 tests passed** |
| Shift service tests | **14 tests passed** |
| Login rate-limit tests | **5 tests passed** |
| API typecheck including specs | Passed |
| Web typecheck | Passed |
| Web offline queue tests | **7 tests passed** |
| Web camera/QR helper tests | **22 new tests passed** |
| Web suite total | **29 tests passed** |
| Demo seed | Passed; 7 demo employees; idempotent event history |
| Web production build | Passed; **44 route entries (35 static pages)** including `/shifts`, `/offline`, `/manifest.webmanifest`, `/qr`, and `/scan` |
| QR admin and employee scan UI | Implemented and typechecked |
| API boot and route mapping | Verified; Nest listened on 3001 and mapped every route |
| Demo login/profile/authorization | Verified through the in-process integration test |
| QR off-shift regression | Verified: `off_shift` recorded, no event, dashboard `absent` |
| Browser UI runtime | Verified: authenticated page smoke, 12 pages all 200 |

## Test coverage added on 2026-11-09

- Corrections: employee linkage, inactive accounts, submission audit and
  notifications, self/branch/organization list scoping, manager branch
  isolation, non-pending decisions, approval creating a manual event,
  rejection without an event, and duplicate-event conflict mapping.
- Leave: organization-bound leave types, overlap rejection, insufficient
  balance, automatic balance-row creation, self/branch scoping, approval
  balance increment, and cross-tenant denial.
- Overtime: future-date rejection, duplicate-date rejection, audit and
  manager notifications, decision authorization, and scoped lists.
- Notifications: role fan-out, ownership checks, unread filtering,
  mark-one/mark-all read, and unread counts.
- Reports: date-range validation, self/branch scope enforcement, totals,
  empty reports, CSV escaping, and SpreadsheetML escaping.
- Audit: tenant scoping, global reads, filters, DTO mapping, and
  best-effort write failure tolerance.
- Self-service: active-account enforcement, profile mapping, permitted
  field updates, and audit before/after values.
- QR tokens: sign/verify round trip, tamper detection, malformed input,
  secret fallback, minimum secret length, TTL clamping, expiry.
- QR service: admin authorization, cross-branch denial, unlinked employee
  denial, invalid/expired/disabled/wrong-branch/replayed/duplicate/
  invalid-sequence outcomes, successful check-in event creation,
  recalculation, and scan-history scoping.

## Demo runtime integration

`apps/api/test/demo-runtime.integration.ts` boots the real Nest application
against the local demo PostgreSQL database and checks health/readiness,
demo employee login, own profile and today attendance, and employee denial
on account and QR administration endpoints. It is excluded from the
default Jest suite and runs with:

```bash
DATABASE_URL="postgresql://workforce:workforce@localhost:55432/workforce?schema=public" npm run test:integration
```

The suite passed inside the combined run (8 tests); the standalone command
exercises the same test against the same demo database.

## Web routes previously verified

`/`, `/attendance`, `/branches`, `/dashboard`, `/employees`, `/login`,
`/me`, `/qr`, `/reports`, `/requests`, `/scan`, `/users`, and the API
proxy routes for auth, employees, leave, me, notifications, overtime, QR
codes, QR scans, reports, requests, and users.

## Camera QR scanning coverage (2026-11-10)

- Token extraction: raw signed token, absolute URL fragment, relative
  fragment/query, URL-encoded token, empty payload, and malformed payload.
- Camera helpers: insecure context, unsupported browsers, mediaDevices
  availability, DOMException name mapping, and stopping every track.
- Result: **22 new web tests**, bringing the web suite to **29 passed**.

## Still pending

1. Recheck PWA offline interaction in a real browser.
2. Complete a production backup/restore drill.

## Notes

- Tests use mocked Prisma clients for service-level authorization and
  workflow logic; database behavior is verified separately with `psql`.
- No production deployment or real employee data was used.
