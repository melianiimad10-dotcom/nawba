# Nawba — Production Progress

Last updated: 2026-12-03

## Current phase

Phase 1 — Authorization, tenancy, and session hardening (complete).

Phase 2 — Account lifecycle backend and account-management UI
(complete).

Phase 3 — Workforce workflows and employee self-service (complete;
backend verified on 2026-11-09).

Phase 4 — Branch QR attendance backend and UI, including camera
scanning (implemented 2026-11-09 and 2026-11-10).

Next: browser UI runtime verification and handover documentation.

## Audit remediation (2026-12-03 — 2026-12-04)

External code audit scored D (49/100): Sécurité 18/100 (weight 40 %),
Architecture 57/100 (35 %), Optimisation 89/100 (25 %). Phases 0–2 are
complete:

- Phase 0 — audit packaging: `scripts/make-audit-zip.mjs` builds an
  archive that includes `README.md`, `LICENSE`, `package-lock.json` and
  the sanitized docs; README gained preview/author sections; demo docs
  no longer print passwords or credential URLs.
- Phase 1 — security: all credential and secret literals were removed
  from `.env.example`, the demo seed, test fixtures, and scripts;
  `SEED_EMPLOYEE_PASSWORD` and `DEMO_DATABASE_URL` are now required
  inputs; test passwords are generated per run.
- Phase 2 — debug traces: every `console.log` in sources and scripts was
  replaced with NestJS `Logger` or `process.stdout.write`.

- Phase 3 — architecture: every flagged long file and function was
  split (i18n messages by domain, API services by responsibility, seed
  scripts by stage, web pages into panels and hooks), duplicated
  status-to-message chains now use the shared `resolveApiErrorMessage`
  helper, nested Prisma payloads were hoisted, and the documented-line
  ratio is above 3 %.
- Phase 4 — optimisation: verification scripts no longer issue fetches
  inside loops (parallel requests or sequential recursion).

Verification: API tests 30 suites/245 passed, web tests 4 suites/40
passed, shared/API/web typecheck and production build passed, and the
local audit-heuristics check reports zero files over 400 lines and
zero functions over 80 lines. Remaining: a fresh deployment (server
header and login TTFB live checks) and the external re-audit.

## UI redesign — Phase 0 and Phase 1 (complete)

- Phase 0 recorded the baseline in `docs/UI_BASELINE.md` and added
  `scripts/verify-ui-routes.mjs` (58 checks across admin, employee,
  anonymous, and self-scoped API responses). Baseline commands passed:
  web typecheck, web build with 44 route entries, 29 web tests, and
  216 API tests.
- Phase 1 added the canonical design tokens (`app/theme.css`), the
  additive primitive stylesheet (`app/ui.css`), self-hosted Inter and
  Noto Sans Arabic through `next/font`, `lucide-react`, and the
  `components/ui` primitive set (buttons, badges, fields, panels,
  page headers, stat cards, empty states, segmented controls, drawers,
  tables, avatars, icon chips).
- Added the missing `/attendance` page-level role guard; the route
  matrix now passes 58/58.
- Verification after Phase 1: web typecheck passed, web production
  build passed with 44 route entries, web tests 29/29, API tests
  26 suites/216 tests, and the authenticated route/API matrix passed
  58/58. Root typecheck and the API production build also passed.
- Browser preview: the login page and authenticated `/me` rendered in
  Arabic RTL with the new tokens and self-hosted fonts. Computed
  `--accent` is `#4e7ff0`, `--wos-surface-1` is `#ffffff`, and the body
  resolves to Noto Sans Arabic.
- Next: Phase 3 — dashboard composition.

## UI redesign — Phase 2 shell and QR page (complete)

- Added the Phase 2 app shell: grouped role-filtered navigation with
  icons, active states, a mobile drawer with overlay/focus/Escape/scroll
  lock, a contextual topbar, user menu, inline language switcher, and a
  navigation-only command palette (`Ctrl/Cmd+K`).
- Redesigned `/qr`: summary stat cards (active, disabled, expiring,
  scan attempts), a security note, branch QR cards with status/expiry,
  copy scan link, download QR, refresh/disable actions, timezone-safe
  timestamps, scan-history filters (result, branch, search), pagination,
  and a print stylesheet.
- Added `ButtonLink` and `formatDateTime`; no API, auth, role, or
  workflow changes.
- Verification: web typecheck, root typecheck, web build (44 route
  entries; `/qr` 3.63 kB), API build, 29 web tests, 216 API tests, and
  59/59 route/API checks including `/qr?result=success&page=1`.
- Browser verification: `/qr` rendered at 1440x900 with the grouped
  sidebar, four stat cards, two branch cards, one live QR image after a
  demo refresh, filters, and two scan-history rows.
- Next: Phase 4 — employees, attendance, requests, and reports.

## UI redesign — Phase 3 dashboard (complete)

- Employee home: pure employees are redirected from `/` and
  `/dashboard` to `/me`; the sidebar omits the dashboard link for them.
  Admins and managers keep their scoped dashboard.
- Dashboard composition: hero with greeting/date/refresh, six icon KPI
  cards, a manager pending-approvals strip from existing endpoints, an
  attendance donut with centre rate and legend, the seven-day hours
  trend, and the attendance table.
- Added `AttendanceDonut`, KPI icon chips, new table/status primitives,
  and timezone-safe attendance rendering.
- Verification: web build 44 route entries (`/dashboard` 49.9 kB),
  root/API typecheck and build passed, web tests 29/29, API tests
  26 suites/216 tests, route/API matrix 61/61 including employee `/`
  and `/dashboard` redirects to `/me`.
- Server-rendered dashboard markers: 6 KPI cards, 2 chart panels,
  donut, 7 attendance rows, grouped sidebar, and the topbar command
  trigger. Browser DOM at `/dashboard` confirmed the same counts; the
  screenshot capture was blocked by the preview safety classifier.
- Next: Phase 5 — branches, users, and shifts.

## UI redesign — Phase 4 admin core (complete)

- Employees: page header with an add-employee drawer, create form in a
  drawer, new table primitives, explicit active/suspended/terminated
  badges, and a manage drawer for profile, transfer, and status actions.
- Attendance: page header, four live attendance stat cards, record-event
  form using `Field`/`Button` primitives, and the updated attendance
  table.
- Requests: segmented pending-approval tabs for corrections, leave, and
  overtime; count badges; new tables; compact decision controls; empty
  state. Correction-type labels and timezone formatting were corrected.
- Reports: filter panel using `Field`/`Button`/`ButtonLink`, six report
  totals as `StatCard`s, status badges, timezone-safe times, and CSV/XLS
  exports.
- Fixed a real Attendance runtime defect: `/api/employees` returns a
  paginated object, not an array; the page now reads `items`.
- Verification: isolated production build passed with 44 route entries;
  root/API typecheck and API build passed; web tests 29/29; API tests
  26 suites/216 tests; route/API matrix 61/61. Employees, Attendance,
  Requests, and Reports returned 200 with their new markers, and
  Attendance rendered the record form and table after the fix.
- The shared `.next` directory was being mutated by another live server
  in the same folder; verification used an isolated `WOS_DIST_DIR`.
  The temporary config override was reverted after the check.
- Next: Phase 6 — self-service, scan, login, offline.

## UI redesign — Phase 5 configuration pages (complete)

- Branches: card layout with department chips, branch edit drawer, and
  department management drawer with create/edit.
- Users: create-account drawer, account table with role badges and
  status, manage drawer with activate/deactivate, reset-token + copy,
  and role changes.
- Shifts: primitive create/assign forms, shift and assignment tables,
  active/ended assignment badges, and the end-assignment action.
- Added `Pencil`, `KeyRound`, and `UserPlus` icons plus localized
  manage/status/token and branch department-count strings.
- Verification: isolated production build passed with 44 route entries;
  root/API typecheck and API build passed; web tests 29/29; API tests
  26 suites/216 tests; route/API matrix 61/61. Branches, Users, and
  Shifts returned 200 with their new markers, and the dev log showed
  clean 200 responses.
- The shared `.next` directory was still being mutated by other live
  servers; verification used an isolated `WOS_DIST_DIR`. The temporary
  config override was reverted after the check.
- Next: Phase 7 — final polish, PWA colors, accessibility/responsive evidence, docs.

## UI redesign — Phase 6 self-service and entry (complete)

- `/me`: profile hero, today card with queue-safe attendance actions,
  four stat tiles, and tabbed history/leave/overtime/notifications
  panels. Profile, leave, and overtime forms moved into drawers;
  notification kinds are localized.
- `/scan`: page header/panel, `Field`/`Button` manual token entry, and
  primitive camera controls; camera lifecycle and offline behavior are
  unchanged.
- `/login`: branded story panel with feature icons and primitive form
  fields/button.
- `/offline`: glass card with icon, message, and retry link.
- Verification: isolated production build passed with 44 route entries;
  root/API typecheck and API build passed; web tests 29/29; API tests
  26 suites/216 tests; route/API matrix 61/61; `/me`, `/scan`, `/login`,
  and `/offline` returned 200 with their new markers and a clean dev
  log.
- The shared `.next` directory was still being mutated by other live
  servers; verification used an isolated `WOS_DIST_DIR`. The temporary
  config override was reverted after the check.
- Next: UI redesign complete; remaining work is deployment and handover.

## UI redesign — Phase 7 final polish (complete)

- PWA manifest colors aligned to the light-glass palette; service worker
  cache bumped to v2.
- Inter and Noto Sans Arabic are vendored under `apps/web/app/fonts` and
  loaded with `next/font/local`; production builds no longer fetch
  Google Fonts at build time.
- Dashboard trend labels now use the organization timezone.
- Employee create-flow empty state uses the shared `EmptyState`.
- Added `docs/UI_VERIFICATION.md` with build, route/role, responsive,
  accessibility, PWA, and limitation evidence.
- All redesign phases complete. No backend, API, authentication, role,
  or workflow behavior changed.
- Next: deployment and handover.

## Completed in the workforce-workflow phase

- Employee self-service API and `/me` UI: own profile, attendance
  history/statistics, check-in/check-out, breaks, temporary exits, and
  returns.
- Attendance correction requests with manager approval/rejection; the
  original event is preserved and approval creates a new manual event.
- Leave types, balances, requests, overlap/balance checks, and approvals.
- Overtime requests, approvals, history, and duplicate-date prevention.
- In-app notifications with unread count and mark-read actions.
- Attendance reports with date/branch/employee filters and CSV/Excel-
  compatible exports.
- Audit service and database triggers that reject UPDATE/DELETE on
  attendance events and audit logs.
- Demo employee account seed and `docs/DEMO_ACCOUNTS.md`.
- Web production build previously passed with **24 routes**, including
  `/me`, `/requests`, `/reports`, and their API proxies.
- Verification on 2026-11-09: API compile passed; 23 test suites and 172
  tests passed; the demo seed completed; database triggers and migration
  state were verified.

## Completed in the QR attendance backend

- Admin-managed branch QR codes with active/disabled state.
- Dependency-free HMAC-SHA256 signed tokens: base64url payload plus
  signature, 60–3600 second TTL, and only the token id/expiry stored in
  PostgreSQL. Raw signed tokens are never persisted.
- Refresh supersedes open tokens; disable supersedes open tokens and
  marks the branch code disabled.
- Scans resolve check-in/check-out from the day's event state and reject
  replayed, expired, disabled, wrong-branch, duplicate, and
  invalid-sequence attempts. Every attempt is recorded in
  `attendance_qr_scans`.
- Successful scans create immutable `attendance_events` rows with
  `source=qr` and recalculate the derived attendance session.
- Client request IDs make scan retries idempotent.
- `QR_TOKEN_SECRET` falls back to `JWT_SECRET`; both must be at least 32
  characters.
- Admin scan history supports branch, employee, result, date, and search
  filters.
- Admin QR page (`/qr`) with code refresh, disable, SVG display, and scan
  history, plus employee scan page (`/scan`) with retry-safe client
  request IDs and AR/FR/EN messages.

## Completed in the camera QR scanning slice

- `/scan` opens the camera only after an explicit "Scan with the
  camera" click; no permission request happens on mount.
- Uses the native `BarcodeDetector` when available and lazily imports
  `jsqr` for other browsers.
- Handles permission denial, missing camera, insecure context,
  unsupported browser, camera-in-use, invalid QR payloads, and repeated
  scans with localized AR/FR/EN messages.
- Stops every media track and cancels decode timers on scanner close,
  component unmount, page hide, and successful decode; frames are never
  recorded or uploaded.
- Manual token entry remains available as the fallback, and `/me` links
  to the scanner.
- `Permissions-Policy` now allows `camera=(self)` for the web origin.
- Verification recorded during implementation: web tests 29 passed
  (22 new camera/QR helper tests), web typecheck passed, production web
  build passed with 44 route entries (35 static pages), and the API
  regression suite passed with 26 suites / 216 tests.

## Completed in the PWA and offline phase

- Added an installable web app manifest and production-only service
  worker registration.
- Added a service worker with app-shell caching and an `/offline`
  fallback.
- Added a localStorage attendance queue for `/me` actions taken offline,
  when the API/proxy is unreachable, or when the proxy returns 5xx.
- Queued events preserve the original `occurredAt`; successful and
  duplicate/invalid responses are removed, while network and server
  failures stay queued. The queue syncs on reconnect and shows a pending
  banner.
- Added AR/FR/EN offline messages and responsive offline styles.
- Web offline queue tests: **7 tests passed**.
- Production web build passed with **44 route entries (35 static
  pages)**, including `/shifts`, `/offline`, and `/manifest.webmanifest`.

## Completed in the branch/department and employee-management phase

- Added audited PATCH endpoints for branches and departments with
  branch and organization scoping.
- Added inline `/branches` branch editing and department create/edit.
- Added employee profile edit, branch/department transfer, and
  suspend/terminate actions with linked-account session revocation.
- Tests: default suite **25 suites / 211 tests**; combined **26 suites /
  221 tests**.

## Verification evidence (2026-11-09)

- `npx prisma generate` — passed (Prisma Client v6.19.3).
- `npx prisma migrate status` — **“Database schema is up to date!”**;
  all seven migrations applied.
- PostgreSQL readiness — the demo container accepts connections on
  55432.
- Database integrity — 137 attendance events, 7 employees, 2 users,
  2 QR scans, and 6 audit logs; `attendance_events_immutable` and
  `audit_logs_immutable` triggers present.
- Local backup/restore drill — dump restored to `workforce_restore`;
  row counts matched live; restore database dropped.
- `npx tsc -p packages/shared/tsconfig.json` — passed.
- `npx tsc -p apps/api/tsconfig.build.json` — passed.
- `node node_modules/jest/bin/jest.js --runInBand --config apps/api/jest.config.js`
  — **26 suites, 216 tests passed** in the default suite.
- `npx tsc --noEmit -p apps/api/tsconfig.json` — passed.
- `npx tsc --noEmit -p apps/web/tsconfig.json` — passed.
- Web offline queue tests — **7 tests passed**.
- API boot — Nest started, mapped every route, and listened on 3001; the
  preview process was stopped by the preview manager after startup.
- Demo seed — executed with `ALLOW_DEMO_SEED=true`; 7 demo employees and
  an idempotent attendance history (no duplicate events).
- `npm run build -w @nawba/web` — passed; **44 route entries (35
  static pages)**, including `/shifts`, `/offline`,
  `/manifest.webmanifest`, `/qr`, and `/scan`.
- Demo runtime integration — **10 tests passed** against the demo
  database (health/readiness, demo login, own profile/today attendance,
  shift list/authorization, and 401/403 denials).
- QR/attendance window alignment — off-shift scans now return
  `off_shift`, create no event, and leave the dashboard status
  consistent; migration `0007_qr_off_shift_result` applied.
- Shifts module — shift CRUD, effective-dated employee assignments,
  branch isolation, audit, and the `/shifts` UI.
- Employee management — admin profile edits, branch/department transfers,
  suspend/terminate with linked-account session revocation, audit rows,
  and per-row `/employees` actions. Combined suite:
  **27 suites, 226 tests passed**.
- Browser UI runtime verification — authenticated page smoke: 12 pages,
  all HTTP 200.

## Prepared in the cloud deployment slice

- Added `render.yaml` (review-only) for two Render Node services and a
  managed PostgreSQL 16 database, with private database access,
  pre-deploy Prisma migrations, generated JWT/QR secrets, and exact
  URL/CORS values left to fill.
- Added `scripts/bootstrap-production.mjs`, a guarded one-off bootstrap
  for the first organization, branch, six roles, eight permissions, and
  super administrator. It never prints the password or database URL and
  does not create demo data.
- Added `docs/CLOUD_DEPLOYMENT.md` with topology, current plan IDs and
  cost estimate, variable table, migrations, URL/CORS order, bootstrap
  inputs, backups, rollback, and open decisions.
- Added `.env.production.example`; updated the deployment runbook,
  production checklist, roadmap, docs index, and README.
- No cloud resources were created and no deployment was performed.
- Blocker: the folder is not a Git repository and has no remote; Render
  Blueprint deployment requires a connected Git repository.

## Prepared in the Vercel frontend slice

- Added `apps/web/vercel.json` for the Next.js project: Next.js
  framework, monorepo install command, and shared + web build command.
- Added root `.vercelignore` excluding `.env*`, nested env files,
  `.vercel/`, tooling, build output, local database artifacts, backups,
  and `sources/`. `sources/` is absent and was not touched.
- Added `docs/VERCEL_DEPLOYMENT.md` with Root Directory `apps/web`,
  include-outside-root, Node 24.x, `API_URL`, Render CORS/QR URL
  requirements, the 404 likely cause, CLI state, and the NestJS API
  feasibility blockers.
- Confirmed locally: no Git repository/remote, no Vercel CLI, no
  `.vercel` linkage, no local database dump files, and no existing
  Vercel config. The existing project state (404, no Git, no env vars)
  is owner-reported and not independently inspectable without access.
- Pinned root `engines.node` to `24.x` so Vercel does not resolve the
  previous `>=20` range to Node 26.
- No deployment, test suite, database creation, or Git connection was
  performed. The local preview remains on `http://localhost:3102`.

## Manual steps required

1. Rotate the live `.env` JWT secret: `npm run rotate:jwt`, then restart
   the API.
2. Apply migrations with `npx prisma migrate deploy` in every new
   environment before startup.
3. For direct `npm run prisma:seed`, add `ALLOW_DEMO_SEED=true` to
   `.env`; `scripts/start-demo.ps1` sets it automatically.
4. Configure `QR_TOKEN_SECRET` if QR tokens should use a secret distinct
   from `JWT_SECRET`.
5. Stop the dev web server before running the production web build.

## Next phase

1. Complete the production backup/restore drill and deployment checklist.
2. Record the optional MFA decision and choose distributed rate limiting
   for multi-instance deployments.
3. Client handover and legal/privacy review.

## Known issues / constraints

- Per-account lockout and application-level per-IP login rate limiting are
  implemented; MFA is not.
- Logout uses token-version revocation; refresh-token rotation is not
  implemented.
- No leave attachments, file uploads, or email/SMS delivery.
- The demo database is local Docker data, not production data.
- No production deployment has been performed or authorized.

## Dark technical console redesign (2026-11-14)

- Replaced the light glass UI with a dark-only technical console:
  graphite surfaces (`#05080d` body, `#0b121a` panels), electric-cyan
  accent (`#22d3ee`), dense tables, mono technical labels, and a fixed
  grid/glow backdrop.
- Added Space Grotesk (display/metrics) and IBM Plex Mono (labels,
  table headers, badges) as self-hosted `next/font/local` assets with
  OFL texts; Inter and Noto Sans Arabic remain the body fonts.
- Rebuilt the shell: 264 px dark sidebar, cyan active rail, mono nav
  groups, `WORKFORCE / OS` wordmark, dark topbar, user menu, command
  palette, mobile drawer, and dark dialogs/drawers.
- Restyled every page surface: login split story, dashboard hero and
  desk calendar, KPI/stat tiles, donut and trend charts, dense employee
  and report tables, request decisions, branch/user/shift drawers, QR
  cards with white quiet zones, scanner frame/scan line, self-service
  tabs, offline/loading/error states, and print output.
- Updated PWA manifest colors to `#05080d`, recolored both icons, and
  bumped the service-worker cache to `workforce-os-v3`.
- Verification: full monorepo build passed (44 web route entries, 35
  static pages); root typecheck and API build passed; web tests 3
  suites/29; API tests 26 suites/229; route/API matrix 61/61.
  Browser evidence at 1440×900 confirmed the dark shell, six KPI
  tiles, dense tables, mono headers/badges, and no horizontal overflow;
  Arabic RTL and the stacked login layout were also checked.
- No backend, API, authentication, role, workflow, attendance-rule, or
  i18n-string changes. Documentation updated in
  `docs/UI_DESIGN_SYSTEM.md` and `docs/UI_VERIFICATION.md`.
