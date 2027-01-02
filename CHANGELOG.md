# Changelog

All notable, verified project changes should be recorded here.

## Unreleased
- Presentation style (2027-01-02): the web interface takes the look of the
  project presentation: ice-white pages, light glass menu and cards, rounded
  corners, one midnight-blue key figure, Manrope headings and DM Sans text. Its
  glass clock fills the sign-in page, instead of the live map, and the `/me`
  banner. Icons, 3D scenes, control screens and the offline receipt checker
  follow. No API, database, permission or text change.
  Verification: API 623 tests, web 675, type check and production build; pages
  opened in a browser with demo data in French, Arabic and English, at desktop
  and phone size, with automatic checks of contrast and horizontal overflow.
- Reminders, action log and printable report (2026-12-25): Nawba itself reports an
  exit that was never recorded and a contract or document about to end
  (migration 0020); a bell and a `/notifications` page show them to every account,
  including managers without an employee record, who saw none before; `/audit` shows
  administrators who changed what; the attendance report prints or saves as PDF
  with a heading, repeated columns and a place to sign.
  Verification: API 623 tests, web 429, integration 126 on PostgreSQL; pages used in
  a browser, and the report saved as real PDF files in French and Arabic.
- Easier to understand (2026-12-25): each role sees at most seven pages, the rest
  under “More options”, with proofs and personal data in their own group; `/start`
  has five steps, schedules included, adds the first place on the spot and stays on
  top of the menu until all are done; a public page, `/nawba`, explains the idea in
  plain words in French, Arabic and English; the guide hides what the kind of
  establishment does not use.
  Verification: API 623 tests, web 419, integration 121 on PostgreSQL; a blank
  organization taken through the five steps, and `/nawba` read in French and in
  Arabic at phone size.
- Corrections after review (2026-12-25): managers and HR can no longer type their
  own punches, mark themselves present or excuse their own absence; a running day
  reads “not started yet” or “at work” instead of absent or missing checkout;
  employees ask for a punch correction from `/me`; administrators add a branch
  from `/branches`; `/me` and `/requests` say when a list could not be loaded
  instead of showing it empty. MIT license declared in every package.json.
  Verification: API 623 tests, web 404, integration 120 on PostgreSQL; the new
  screens used in a browser in French, and the branch form in Arabic on a phone size.
- For schools, restaurants and factories (2026-12-25): the kind of establishment
  changes words and menus; “Who is here?” calls the roll by class, team or
  workshop, names the missing and keeps a coarse reason; a 3D presence screen can
  be projected without showing pupils’ names; the dashboard answers four plain
  questions; `/start` sets Nawba up in four steps. `demo-jour` also creates a
  fictional school (docs/ROLL_CALL.md). Build tools updated after new npm advisories.
  Verification: API 616 tests, web 400, integration 119 on PostgreSQL, npm audit
  0; roll call, presence screen, dashboard and set-up used in a browser on the box,
  in French and Arabic, at desktop size and 390 px.
- Simpler for newcomers (2026-12-25): a public page, `/decouvrir`, lets anyone try
  to cheat an example notebook and see why it shows, in three languages; the
  menu lists everyday pages first and the others under “More options”.
- Witness phones, alerts and replay (2026-12-24): each phone checks with a Merkle
  consistency proof that the register was only extended, so that a complete
  rewrite is detected; nine readable rules point at doubtful punches, with one
  audited human conclusion; the control centre replays any recorded day on the
  map. Added `demo-fraude --totale` to demonstrate a complete rewrite.
  Verification: API 602 tests, web 327, integration 112 on PostgreSQL; the
  complete rewrite was performed on the box and a browser that had seen the
  register before raised the alarm.
- Guide, holidays, absences, personal data (2026-12-24): an in-app guide of all
  features in three languages, also produced as docs/FONCTIONNALITES.md; public
  holidays, so that a planned person is off rather than absent; an absence
  simulation that suggests replacements within the rest rules and writes nothing;
  and a password-protected copy of one's own data (JSON, CSV).
  Verification: API 546 tests, web 281, integration 94 on PostgreSQL; the four
  pages were used in a browser on the box.
- Shift swaps (2026-12-24): two colleagues exchange their shifts for one to seven
  days, with the consent of both and a decision by a manager who takes no part.
  Rest, days in a row and leave are checked again at approval
  (docs/SHIFT_SWAPS.md).
- Security review (2026-12-24): opposite decisions can no longer both succeed,
  managers cannot approve their own overtime, typed punches are sealed as manual,
  the lockout holds against parallel guesses, and the box API uses a limited
  database account. Added pages to change a password and to use a reset link.
  Verification: API 512 tests, web 242, integration 77 on PostgreSQL; swaps,
  password change and reset were used in a browser on the box.
- File access register (2026-12-24): each employee reads which role opened their
  profile, HR history or payslips, and when. Lists are not recorded
  (docs/FILE_ACCESS.md).
- Fair rota (2026-12-23): nights and weekends counted from the punches, a
  proposal for the next weeks that keeps totals close and respects rest and
  leave, and an explicit decision written to the audit log. Employees see their
  own share without any colleague's name.
  Verification: API 479 tests, web 229, integration 52 on PostgreSQL.
- Account and server security (2026-12-23): optional two-step sign-in with
  recovery codes, a list of signed-in devices that can be signed out one by one,
  a servers page for the platform owner, and one encrypted, verified backup a
  day in the box. Signing out now ends the current device only.
- Control centre (2026-12-23): full-screen live view with a 3D map of the
  branches, an attendance feed, the state of the sealed register, and live
  cameras. The dashboard shows a presence timeline built from the punches, and
  payroll shows the flow from gross to net. Branches can be placed on the map by
  wilaya. Live cameras are never recorded; every viewing is written in a register
  that employees can read. Added `three` and `qrcode` (MIT) to the web
  application. Fixed an endless redirect between the sign-in page and the
  dashboard with an expired session.
  Verification: API 439 tests, web 214, integration 42 on PostgreSQL; a phone
  picture simulated in a browser was watched live through the box over HTTPS.
- Verifiable Nawba (2026-12-22): attendance events are sealed in a hash chain
  written by PostgreSQL, employees download signed receipts, and two standalone
  verifiers check them without the server. Payroll rules moved to a readable
  JSON file with sources; each payslip line shows its formula and can be
  recomputed in the browser. Every payslip version is kept. Payroll now covers
  part-time work, employees hired during the month, and months after 2026.
  Added a Docker distribution for one computer, contribution files, and a
  licence review. The licence now names the Nawba contributors.
  Verification: API 363 tests, web 77, integration 28 on PostgreSQL, typecheck
  and production build passed; tampering was exercised in a browser as
  administrator and employee.
- Audit remediation, Phases 3–4 (2026-12-04): split every flagged long
  file and function (i18n messages by domain, API services by
  responsibility, seed by stage, web pages into panels and hooks),
  hoisted nested Prisma payloads to reduce brace depth, replaced
  duplicated status-to-message chains with the shared
  `resolveApiErrorMessage` helper, and documented the codebase above
  the 3 % comment threshold. Removed the remaining fetch-in-loop
  patterns in the verification scripts. Verification: API tests 30
  suites/245 passed, web tests 4 suites/40 passed, shared/API/web
  typecheck and production build passed, and the local
  audit-heuristics check reports zero files over 400 lines and zero
  functions over 80 lines.
- Audit remediation, Phases 0–2 (2026-12-03): added `LICENSE` (MIT),
  `scripts/make-audit-zip.mjs` (archive that includes README, LICENSE and
  `package-lock.json`), README author/preview sections, and sanitized
  demo documentation. Removed every credential and secret literal from
  tracked sources and docs: env templates now carry empty values; the
  demo seed, demo scripts, and verification scripts read
  `SEED_EMPLOYEE_PASSWORD` and `DEMO_DATABASE_URL`; unit-test fixtures
  generate random values. Replaced every `console.log` in sources and
  scripts with structured or stdout output. Verification: API tests 27
  suites/245 passed, web tests 4 suites/40 passed, typecheck
  (shared/API/web) passed. Architecture refactor, optimisation, and the
  re-audit remain open.
- Replaced the light glass UI with a dark technical console: graphite
  surfaces, electric-cyan accents, Space Grotesk display type, IBM Plex
  Mono technical labels, dense operational tables, a new
  `WORKFORCE / OS` wordmark, dark PWA colors/icons, and service-worker
  cache `workforce-os-v3`. Verification: full monorepo build passed
  (44 web route entries), root typecheck passed, web tests 29/29, API
  tests 26 suites/229, and route/API matrix 61/61. No backend, API,
  auth, role, workflow, attendance-rule, or i18n-string changes. See
  `docs/UI_VERIFICATION.md`.
- Completed Phase 7 final UI polish: PWA manifest colors aligned to the
  light-glass palette, service-worker cache bumped to v2, Inter and
  Noto Sans Arabic vendored under `apps/web/app/fonts` and loaded with
  `next/font/local` so builds do not fetch Google Fonts, dashboard trend
  labels use the organization timezone, and the employee create-flow
  empty state uses the shared primitive. Added
  `docs/UI_VERIFICATION.md` with build, route/role, responsive,
  accessibility, PWA, and limitation evidence. All UI redesign phases
  are complete; no backend/API/auth/role/workflow changes. Final
  evidence: isolated production build with 44 routes, root/API
  typecheck and API build, web tests 29/29, API tests 26 suites/216,
  and route/API matrix 61/61.
- Completed Phase 6 self-service and entry pages: `/me` now has a
  profile hero, today card with queue-safe attendance actions, four
  stat tiles, and tabbed history/leave/overtime/notifications panels
  with profile, leave, and overtime forms in drawers and localized
  notification kinds; `/scan` uses primitive manual-entry and camera
  controls while preserving the camera lifecycle and offline behavior;
  `/login` uses a branded story, feature icons, and primitive form
  fields; `/offline` uses a glass card with retry. Verification:
  isolated production build passed with 44 route entries; root/API
  typecheck and API build passed; web tests 29/29; API tests
  26 suites/216; route/API matrix 61/61; `/me`, `/scan`, `/login`, and
  `/offline` all returned 200 with their new markers and a clean dev
  log. The shared `.next` was still contended, so verification used an
  isolated `WOS_DIST_DIR`; the temporary config override was reverted.
- Completed Phase 5 configuration pages: Branches now uses branch cards,
  department chips, an edit drawer, and a department-management drawer;
  Users has a create-account drawer, role/status table, and a manage
  drawer with activation, reset-token copy, and role changes; Shifts
  uses primitive create/assign forms, new tables, active/ended
  assignment badges, and the end-assignment action. Added `Pencil`,
  `KeyRound`, and `UserPlus` icons and localized manage/status/token
  strings. Verification: isolated production build passed with 44 route
  entries; root/API typecheck and API build passed; web tests 29/29;
  API tests 26 suites/216; route/API matrix 61/61; Branches, Users, and
  Shifts all returned 200 with their new markers and a clean dev log.
  The shared `.next` was still contended, so verification used an
  isolated `WOS_DIST_DIR`; the temporary config override was reverted.
- Completed Phase 4 admin core: Employees now uses an add-employee
  drawer and a manage drawer for profile, transfer, and status actions
  with explicit status badges; Attendance uses live stat cards, a
  primitive-based record form, and the updated table; Requests uses
  pending-approval tabs, count badges, compact decision controls, and
  corrected type/timezone labels; Reports uses a filter panel, six stat
  totals, status badges, timezone-safe times, and CSV/XLS actions.
  Fixed a real Attendance defect where `/api/employees` was treated as
  an array instead of a paginated object. Verification: isolated
  production build passed with 44 route entries; root/API typecheck and
  API build passed; web tests 29/29; API tests 26 suites/216; route/API
  matrix 61/61; all four admin-core pages returned 200 with their new
  markers. The shared `.next` directory was being mutated by another
  live server, so verification used an isolated `WOS_DIST_DIR`; the
  temporary config override was reverted.
- Completed Phase 3 dashboard composition: employee-only accounts now
  land on `/me` from `/` and `/dashboard`; admins and managers keep a
  scoped dashboard with six icon KPI cards, a manager approval strip
  from existing endpoints, an attendance donut, the seven-day hours
  trend, and the attendance table. Added `AttendanceDonut`, KPI icons,
  the new table/status primitives, and timezone-safe attendance
  rendering. Verification: web build 44 routes (`/dashboard` 49.9 kB),
  root/API typecheck and build passed, web tests 29/29, API tests
  26 suites/216 tests, route/API matrix 61/61 including employee
  redirects, and server-rendered/browser DOM checks confirmed 6 KPIs,
  2 chart panels, the donut, 7 attendance rows, grouped nav, and the
  command trigger.
- Completed the Phase 2 app shell and redesigned the branch QR page.
  The shell adds grouped role-filtered navigation with icons, a mobile
  drawer, a contextual topbar, a user menu, an inline language switcher,
  and a navigation-only command palette (`Ctrl/Cmd+K`). The `/qr` page
  adds QR summary cards, branch code cards with copy/download and
  refresh/disable actions, timezone-safe timestamps, result/branch/search
  filters, pagination, and print styles. Added `ButtonLink` and
  `formatDateTime`; no API, auth, role, or workflow behavior changed.
  Verification: web/root typecheck passed; web build passed with 44 route
  entries (`/qr` 3.63 kB); API build passed; web tests 29/29; API tests
  26 suites/216 tests; route/API matrix 59/59 including
  `/qr?result=success&page=1`; browser check rendered the QR page at
  1440x900 with four stat cards, two branch cards, one live QR, filters,
  and two scan-history rows.
- Started the premium light-glass UI redesign. Phase 0 recorded the
  authenticated route/API baseline in `docs/UI_BASELINE.md` and added
  `scripts/verify-ui-routes.mjs` (58 checks across admin, employee,
  anonymous, and employee self-scoping). Phase 1 added canonical
  design tokens (`app/theme.css`), the additive primitive stylesheet
  (`app/ui.css`), self-hosted Inter and Noto Sans Arabic through
  `next/font`, `lucide-react`, and the `components/ui` primitive set.
  Also added the missing `/attendance` page-level role guard.
  Verification: web typecheck passed, web production build passed with
  44 route entries, web tests 29/29, API tests 26 suites/216 tests, and
  the route/API matrix passed 58/58. No API, auth, role, or workflow
  behavior changed.
- Prepared a review-only Render deployment proposal: `render.yaml` with
  two Node web services and managed PostgreSQL 16, pre-deploy Prisma
  migrations, generated JWT/QR secrets, exact URL/CORS values left to
  fill, a guarded one-off production bootstrap, and a cloud deployment
  runbook. No cloud resources were created and no test suite was run.
- Prepared a Vercel frontend deployment proposal: `apps/web/vercel.json`
  with Next.js framework, workspace install/build commands, a root
  `.vercelignore` excluding `.env*`, local database artifacts, tooling,
  and `sources/`, plus `docs/VERCEL_DEPLOYMENT.md` with project settings,
  environment variables, Render API URL/CORS requirements, the 404
  diagnosis, and the NestJS-on-Vercel feasibility blockers. No deploy,
  test suite, database, or Git connection was performed.
- Added camera-based branch QR scanning to the employee attendance flow:
  an explicit "Scan" click requests camera access; the scanner uses the
  native `BarcodeDetector` when available and lazily loads `jsqr`
  otherwise; permission denial, missing hardware, insecure contexts,
  cameras in use, invalid QR payloads, and repeated scans show localized
  AR/FR/EN messages; the stream stops on close, unmount, page hide, and
  successful decode. Existing manual token entry remains the fallback.
  Verification recorded during implementation: web tests 29 passed
  (22 new camera/QR helper tests), web typecheck passed, production web
  build passed with 44 route entries (35 static pages), and the API
  regression suite passed with 26 suites / 216 tests.
- Added per-IP login rate limiting: configurable 10 attempts per 60-second
  window by default, 429 responses with retry metadata, trusted-proxy
  support, and tests. Default suite: 26 suites / 216 tests; combined:
  27 suites / 226 tests.
- Completed a local backup/restore drill: a 92 KB custom-format dump was
  restored into `workforce_restore`, row counts matched the live database
  (1 organization, 2 branches, 7 employees, 2 users, 137 attendance
  events, 6 audit rows), and the restore database was dropped.
- Added branch and department editing: audited PATCH APIs, branch-scoped
  authorization, and inline `/branches` management with department create
  and edit. Default suite: 25 suites / 211 tests; combined: 26 suites /
  221 tests.
- Added employee management: admin profile edits, branch/department
  transfers, suspend/terminate with linked-account session revocation,
  audit rows, and per-row `/employees` actions. Default suite: 24 suites
  / 203 tests; combined: 25 suites / 213 tests.
- Added shift management: API CRUD, effective-dated employee
  assignments, branch isolation, audit rows, and the `/shifts` UI with
  AR/FR/EN messages. Default suite: 24 suites / 195 tests; combined with
  integration: 25 suites / 205 tests. Web production build: **44 route
  entries (35 static pages)**, including `/shifts`, `/offline`, and
  `/manifest.webmanifest`.
- Added the PWA and offline attendance slice: installable manifest,
  production-only service worker with an `/offline` fallback, localStorage
  attendance queue with automatic retry on reconnect, pending-sync banner,
  and AR/FR/EN offline messages. Offline queue tests: **7 passed**.
- Fixed QR next-action selection to use the same shift/event window as
  attendance calculation. Off-shift scans now return `off_shift` and
  create no attendance event (migration `0007_qr_off_shift_result`), with
  regression tests for regular, overnight, non-working-day, and no-shift
  cases. Combined suite: **24 suites, 189 tests passed**.
- Added a demo runtime integration test (`npm run test:integration`) that
  boots the real API against the demo database and checks health,
  employee login/profile/today attendance, and employee denial on
  account and QR administration endpoints. It passed: **8 tests**,
  bringing the combined API suite to **24 suites, 180 tests passed**.
- Added the QR attendance UI: `/qr` branch code management with refresh,
  disable, SVG display, and scan history; `/scan` employee scan flow with
  retry-safe client request IDs; QR API proxies; and AR/FR/EN messages.
  Web production build passed with **29 routes**.
- Added branch QR attendance backend: admin-managed branch codes,
  HMAC-SHA256 signed short-lived tokens, replay/duplicate/sequence
  rejection, immutable `source=qr` attendance events, scan history, and
  idempotent client retries. Added migration `0006_qr_attendance`.
- Added workflow and QR test suites: **23 suites, 172 tests passed**,
  covering corrections, leave, overtime, notifications, reports, audit,
  self-service, QR tokens, and QR scan outcomes.
- Verified on 2026-11-09: Prisma Client regeneration, shared package
  build, API production compile, API typecheck, web typecheck, all six
  migrations applied, both immutability triggers present, and the demo
  seed completed with 7 employees and 136 attendance events.
- Added workforce workflows: employee self-service profile and
  attendance, attendance corrections, leave, overtime, in-app
  notifications, attendance reports with CSV/Excel-compatible exports,
  audit writes, and database immutability triggers. Added migration
  `0005_workforce_workflows`.
- Added `/me`, `/requests`, and `/reports` UI with AR/FR/EN translations.
  Web production build passed with **24 routes**.
- Added the required demo employee account seed and
  `docs/DEMO_ACCOUNTS.md`.
- Security: added an explicit `global`/`organization`/`branch`/`self`
  scope resolver. Unknown roles are denied; multi-role users receive the
  highest explicit scope. Removed the employee-only role-name heuristic
  from data-access decisions.
- Security: tenant-bound role assignments with required
  `user_roles.organizationId`, a foreign key, and migration
  `0003_session_and_tenant_roles`. Login and the JWT guard ignore role
  rows from another organization.
- Applied migration `0003_session_and_tenant_roles` to the demo database
  and verified the required columns, tenant backfill, foreign key, and
  index.
- Added the account-lifecycle backend: users module, admin-created
  accounts, employee linking, role replacement, activation/deactivation
  with session revocation, generated temporary passwords, single-use
  password-reset tokens, login lockout, and password-change/reset
  endpoints. Added and applied migration `0004_account_lifecycle`;
  lockout columns, reset-token table, FK/index, and Prisma migration
  record verified. API tests: 14 suites, 78 tests passed; API compile
  passed.
- Added the account-management web UI: `/users` list and create form,
  role editor, activate/deactivate actions, reset-token display, sidebar
  link, and AR/FR/EN messages. Web production build passed with 15 routes.
- Verified the demo seed with `ALLOW_DEMO_SEED=true`: 6 employees, 18
  events for today, and tenant-bound role assignments with no missing
  organization IDs.
- Security: session revocation with `User.tokenVersion`; logout increments
  the counter and the guard rejects stale tokens. The web logout route
  revokes the API token before clearing the cookie.
- Security: employee directory now returns paginated
  `{ items, total, page, pageSize }` with `search`, `status`, and
  `departmentId` filters; page size is capped at 100 and the list uses an
  explicit select.
- Security: `GET /organizations/:id` returns only the branches the caller
  may see; branch managers receive their own branch.
- Security: added CSP, HSTS, frame denial, nosniff, referrer, and
  permissions headers to the web app and API; CORS fails closed when
  `CORS_ORIGIN` is unset.
- Security: added `GET /api/health/ready` for PostgreSQL readiness while
  keeping `/api/health` as liveness.
- Safety: the demo seed refuses production or missing
  `ALLOW_DEMO_SEED=true` and refreshes stored password hashes when seed
  passwords change.
- Refactor: branch listing uses the centralized scope resolver.
- Tests: 13 suites, 63 tests passed. Shared build, API compile, and web
  production build (15 routes) passed.
- Docs: updated README, API, database, security, progress, tasks, and this
  changelog.

## Previous work
- Linked user accounts to employee records, added employee identity to
  JWTs, and enforced employee self-scope for profiles and attendance.
  Added migration `0002_user_employee_link`.
- Hardened authorization: registered JWT/Roles guards, added HTTP 401
  e2e coverage, denied branchless non-wide attendance access, and
  validated cross-tenant employee/department references.
- Restricted branch and department read endpoints to non-employee roles.
- Added an optional demo employee account controlled by
  `SEED_EMPLOYEE_EMAIL` / `SEED_EMPLOYEE_PASSWORD`.
- Added attendance engine: shifts, shift assignments, immutable attendance
  events, timezone-aware calculations, derived sessions, and dashboard KPIs.
- Added authenticated Next.js experience: HttpOnly cookie login, app shell,
  dashboard, employees list/create, attendance recording, and branches.
- Added organization-timezone display throughout the web UI.
- Added demo seed with 2 branches, 3 departments, 6 employees, 2 shifts,
  assignments, and 19 attendance events.
- Added idempotent attendance ingestion via a unique constraint on
  employee/type/timestamp.
- Added a reusable API smoke test (`npm run smoke:api`) covering health,
  login, and dashboard.
- Added Arabic, French, and English dictionaries, locale persistence,
  RTL/LTR layout, and localized API errors.
- Updated initial migration, API documentation, architecture, database,
  security, roadmap, and task tracking.

## 2026-11-08
- Added Foundation slice: npm-workspaces monorepo (`apps/api`, `apps/web`,
  `packages/shared`).
- Added NestJS API with JWT auth, RBAC guards, organization/branch scoping,
  Zod validation, and health endpoint.
- Added Prisma/PostgreSQL schema and initial migration.
- Added Jest unit tests and health e2e test.
- Added local Docker PostgreSQL setup instructions in README.

## 2026-11-07
- Project documentation starter structure created.
- Original PRD v1.0 placed at `docs/PRD.md`.
