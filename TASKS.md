# Nawba Tasks

Use this file to track work. Mark a task complete only after its acceptance criteria and tests are verified.

## Current status
- [x] PRD reviewed by Claude Code
- [x] Ambiguities and open decisions listed
- [x] Architecture proposal reviewed and approved
- [x] Database proposal reviewed and approved
- [x] MVP implementation plan approved

## Active work
- [x] Foundation monorepo scaffold (`apps/api`, `apps/web`, `packages/shared`)
- [x] Prisma schema + initial migration for foundation and attendance tables
- [x] JWT auth + RBAC guards + organization/branch scoping
- [x] Attendance engine: shifts, assignments, immutable events, calculations, dashboard
- [x] Authenticated Next.js app: login, dashboard, employees, attendance, branches
- [x] Demo seed with branches, employees, shifts, and attendance scenarios
- [x] Record-level authorization and User↔Employee linkage
- [x] Migration 0002_user_employee_link applied
- [x] Internationalization (AR/FR/EN, RTL/LTR, locale cookie)
- [x] Explicit scope resolver and unknown-role denial
- [x] Tenant-bound role assignments (migration 0003)
- [x] Session revocation with `tokenVersion` and API-backed logout
- [x] Paginated employee directory with DTO select
- [x] Organization branch restriction and fail-closed CORS
- [x] Web/API security headers and health readiness probe
- [x] Demo seed production guard and password-hash rotation
- [x] Account lifecycle backend (users, lockout, reset tokens)
- [x] Account management web UI
- [x] Apply migration 0004 to the demo database
- [x] Employee self-service API and `/me` UI
- [x] Attendance correction workflow
- [x] Leave management
- [x] Overtime management
- [x] Notifications
- [x] Reports and CSV/Excel-compatible exports
- [x] Audit service and DB immutability triggers
- [x] Demo employee account seed/docs
- [x] Workflow backend compile/tests/seed verification
- [x] Branch QR attendance backend (signed tokens, scan audit, replay protection)
- [x] QR attendance admin/scan UI
- [x] Camera-based QR scanning with permission, error, repeat-scan, and
      manual-fallback handling
- [x] QR/attendance window alignment and off-shift rejection
- [x] Branch and department editing
- [x] Employee profile edit, transfer, and status actions
- [x] Production web build (44 route entries)
- [x] Demo runtime API verification (integration test)
- [x] Authenticated browser page smoke (12 pages, all 200)
- [x] PWA manifest, service worker, and offline fallback
- [x] Offline attendance queue with automatic retry
- [ ] PWA/offline interactive browser verification
- [x] Login rate limiting
- [x] Local backup/restore drill
- [x] Prepare Render deployment blueprint (`render.yaml`)
- [x] Prepare guarded production bootstrap and cloud deployment runbook
- [x] Prepare Vercel frontend configuration, upload exclusions, and runbook
- [ ] Set Vercel project Root Directory and Node 24.x
- [ ] Set Vercel `API_URL` and update Render CORS/QR URLs
- [ ] Deploy the Vercel frontend after approval
- [ ] Connect Git remote and create Render resources after approval
- [ ] Configure Render URLs/CORS and run production migrations
- [ ] Bootstrap first organization, branch, and super administrator

## UI redesign
- [x] Phase 0 — baseline, route/role matrix, and `verify-ui-routes.mjs`
- [x] Phase 1 — design tokens, self-hosted fonts, `lucide-react`,
      UI primitives, and the `/attendance` page guard
- [x] Phase 2 — app shell: grouped sidebar, topbar, mobile drawer
- [x] QR page — branch codes, copy/download, filters, scan history
- [x] Phase 3 — dashboard composition and employee `/me` home
- [x] Phase 4 — employees, attendance, requests, reports
- [x] Fixed Attendance employee pagination contract
- [x] Phase 5 — branches, users, shifts, QR
- [x] Phase 6 — self-service, scan, login, offline
- [x] Phase 7 — i18n/timezone/a11y polish, PWA colors, final evidence

## Verification evidence (2026-11-09)
- `npx prisma generate` — passed (Prisma Client v6.19.3).
- `npx prisma migrate status` — “Database schema is up to date!”;
  seven migrations applied.
- PostgreSQL readiness — demo container accepts connections on 55432.
- Database counts — 137 attendance events, 7 employees, 2 users, 2 QR
  scans, 6 audit logs; both immutability triggers present.
- Local backup/restore drill — row-count parity confirmed and restore
  database dropped.
- `npx tsc -p packages/shared/tsconfig.json` — passed.
- `npx tsc -p apps/api/tsconfig.build.json` — passed.
- API tests — **26 suites, 216 tests passed** in the default suite.
- `npx tsc --noEmit -p apps/api/tsconfig.json` — passed.
- `npx tsc --noEmit -p apps/web/tsconfig.json` — passed.
- Demo seed — passed with `ALLOW_DEMO_SEED=true`; 7 demo employees and
  idempotent attendance history.
- `npm run build -w @nawba/web` — passed; **44 route entries (35
  static pages)**, including `/shifts`, `/offline`,
  `/manifest.webmanifest`, `/qr`, and `/scan`.
- Demo integration suite — **10 tests passed** against the demo database;
  combined suite **27 suites, 226 tests passed**.
- Demo login/profile/authorization — verified in-process.
- Authenticated browser page smoke — 12 pages, all HTTP 200.

## Manual steps
- Run `npm run rotate:jwt` once, then restart the API.
- Add `ALLOW_DEMO_SEED=true` to `.env` before a direct demo seed.
- Set `QR_TOKEN_SECRET` if QR tokens should use a secret distinct from
  `JWT_SECRET`.

## Presentation style (2027-01-02)
- [x] Tokens, menu, buttons, cards and tables
- [x] Sign-in, dashboard and `/me`
- [x] Control screens, 3D scenes, public pages, receipt checker and icons
- [x] Verification — build, type check, web 675, API 623, pages in a browser

## Dark technical redesign (2026-11-14)
- [x] Foundation — dark tokens, Space Grotesk + IBM Plex Mono, PWA colors/icons, SW v3
- [x] Shell and primitives — sidebar, topbar, wordmark, panels, buttons, badges, fields, tables, drawers
- [x] Dashboard and `/me` surfaces
- [x] Admin core — employees, attendance, requests, reports
- [x] Configuration — branches, users, shifts
- [x] QR, scan, login, offline, loading, and error surfaces
- [x] Verification — monorepo build, typecheck, web 29/29, API 26/229, route matrix 61/61
- [ ] Optional — remove legacy light aliases once no page uses them

## Audit remediation (2026-12-03)
- [x] Audit archive script including README, LICENSE, and lockfile
- [x] LICENSE (MIT) and README authors/preview sections
- [x] Remove credential/secret literals from env templates, seed, tests, scripts, and docs
- [x] Require `SEED_EMPLOYEE_PASSWORD` and `DEMO_DATABASE_URL` in demo flows
- [x] Replace `console.log` in sources and scripts with structured/stdout output
- [x] Verification — API 30 suites/245, web 4 suites/40, typecheck + build passed
- [x] Architecture: split functions > 80 lines and files > 400 lines
- [x] Architecture: deduplicate blocks and reduce nesting
- [x] Comments: raise documented-line ratio above 3 %
- [x] Optimisation: remove fetch-in-loop patterns
- [ ] Optimisation: improve login TTFB (deployment-dependent)
- [ ] Redeploy and re-run the external audit

## Verifiable Nawba (2026-12-22)
- [x] Tamper-evident attendance ledger, signed receipts, standalone verifiers
- [x] Open payroll rules, explained payslips, recalculation in the browser
- [x] Payslip version history protected by the database
- [x] Part-time employees and employees hired during the month
- [x] Payroll months after 2026, with a warning while rules are unreviewed
- [x] Licence holder renamed to Nawba contributors
- [x] Verification — API 40 suites/363, web 9 suites/77, integration 28 on
      PostgreSQL, typecheck, build, 14 admin and 6 employee pages at 375 px in
      French and Arabic
- [x] Self-hosted distribution (see `docs/SELF_HOSTING.md`)
- [ ] Accountant review of the payroll rules, and of the 2027 finance law
- [ ] Deploy migrations 0011 and 0012 with the new API and web versions

## Control centre and cameras (2026-12-23)
- [x] Full-screen control centre with a 3D map, event feed, and register state
- [x] Presence timeline and pay flow
- [x] Live cameras with a register of viewings that employees can read
- [x] A phone can be used as a camera
- [ ] Test with a real IP camera and real phones
- [ ] Legal review of camera use (law 18-07) before real use
