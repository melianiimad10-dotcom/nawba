# UI Baseline — Phase 0

Date: 2026-11-11

Scope: `apps/web` UI, the existing demo API, and the demo database.
No application source code was changed during Phase 0.

## Environment

- Node.js `24.20.0`, npm `11.19.0`, Windows 11, Git Bash.
- API `http://localhost:3001` — `/api/health` and
  `/api/health/ready` returned `200`.
- Web preview `http://localhost:3102` — previous production build.
- PostgreSQL 16 in Docker, container `workforce-demo-db`, port
  `55432`.

## Baseline commands

| Command | Result |
| --- | --- |
| `npm run build -w @workforce/shared` | exit `0` |
| `npx tsc --noEmit -p apps/web/tsconfig.json` | exit `0` |
| `npm run test:web` | 3 suites, 29 tests passed |
| `npm test` | 26 suites, 216 tests passed |
| `npm run build -w @workforce/web` | exit `0`, 44 route entries (35 static pages) |
| `node scripts/verify-web-pages.mjs` | admin: 12 pages, all `200` |
| `node scripts/verify-ui-routes.mjs` | 58 checks, 57 passed, 1 known failure |

## Route and role baseline

- **Admin (`super_admin`)**: `/dashboard`, `/attendance`,
  `/employees`, `/branches`, `/users`, `/me`, `/requests`,
  `/reports`, `/qr`, `/shifts`, `/scan`, and `/offline` all returned
  `200`.
- **Employee (`employee`)**: `/dashboard`, `/me`, `/scan`, and
  `/offline` returned `200`.
- **Employee guarded pages**: `/employees`, `/branches`, `/users`,
  `/requests`, `/reports`, `/qr`, and `/shifts` return a streamed
  `200` response containing a `NEXT_REDIRECT` marker that sends the
  browser to `/dashboard`. They are not raw HTTP `307` responses
  because the App Router streams the `loading.tsx` shell first.
- **Employee `/attendance`**: returned `200` with no page-level
  guard. This is a known defect; the page must redirect like the
  other admin pages.
- **Anonymous**: `/login`, `/offline`, `/manifest.webmanifest`, and
  `/sw.js` returned `200`; `/`, `/dashboard`, and `/me` returned
  `307` with `Location: /login`.

## API authorization baseline

- Employee requests rejected with `403`:
  `/api/employees`, `/api/users`, `/api/branches`, `/api/shifts`,
  and `/api/qr-codes`.
- Employee requests accepted and self-scoped:
  - `/api/attendance/dashboard` — 1 row, 0 foreign rows.
  - `/api/reports/attendance` — 11 rows, 0 foreign rows.
  - `/api/attendance/corrections?status=pending` — 0 items.
  - `/api/leave/requests?status=pending` — 0 items.
  - `/api/overtime/requests?status=pending` — 0 items.
- Admin requests returned `200` for all checked endpoints.

## Findings carried into the redesign

1. **Missing `/attendance` page guard.** The API already rejects
   employee directory access, but the page itself is reachable.
2. **Streamed redirects.** HTTP-only page checks must inspect the
   `NEXT_REDIRECT` marker or use a real browser.
3. **Employee status badge bug.** `employees/page.tsx` always uses
   `badge-success`, so `suspended` and `terminated` appear green and
   untranslated.
4. **Raw enum strings.** Notification kinds, request types, overtime
   minutes, and non-active employee statuses are rendered without
   localized labels.
5. **Timezone inconsistency.** Only `/dashboard` and `/attendance`
   pass `user.timezone` to `Intl.DateTimeFormat`; the other pages rely
   on the process/browser default. No `TZ` is set in `.env`.
6. **Unstyled decision-note input.** The input in
   `requests/decision-buttons.tsx` is outside `.field`, so it receives
   no form styling.
7. **Stale PWA colors.** `app/manifest.ts` still uses `#f4f1e8` and
   `#0f766e`, and fixes `lang: 'ar'` / `dir: 'rtl'`.
8. **Token drift.** `globals.css` has two `:root` blocks; `glass.css`
   overrides both. Hardcoded colors remain.
9. **Inline layout styles.** `/me`, `/branches`, and `/shifts` use
   inline `style` objects.
10. **Accessibility gaps.** Field-level `aria-invalid`,
    `aria-describedby`, and focus management in disclosures are
    missing.
11. **Logout pending label.** The button shows `…` instead of a
    localized pending label.

## Files added in Phase 0

- `scripts/verify-ui-routes.mjs` — authenticated UI route and API
  authorization verification for admin, employee, and anonymous
  states. It prints statuses and redirect markers only; it never
  prints credentials or tokens.
- `docs/UI_BASELINE.md` — this document.

## Baseline limitation

The browser preview tool was temporarily unavailable during Phase 0,
so visual screenshots were not captured. The baseline evidence above
is command- and response-level. Visual checks are scheduled for the
Phase 1 verification pass.

## Phase 1 resolution

- `/attendance` now redirects non-managers to `/dashboard`.
- The updated route/API matrix passes 58/58.
- The Phase 1 browser preview rendered the login page in Arabic RTL
  with the new tokens and self-hosted fonts; authenticated visual checks
  continue in the Phase 1 verification report.
