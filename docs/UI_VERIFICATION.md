# UI Verification — Dark Technical Console

Date: 2026-11-14

Status: The dark technical redesign is implemented. No backend, API,
authentication, role, workflow, attendance-rule, or i18n-string behavior
was changed.

## Build and tests

| Check | Result |
| --- | --- |
| Full monorepo build | shared, API, and web passed; web emitted 44 route entries (35 static pages) |
| Root typecheck | passed (shared build, API typecheck, web typecheck) |
| API build | passed |
| Web tests | 3 suites / 29 tests passed |
| API tests | 26 suites / 229 tests passed |
| Route/API matrix | 61/61 checks passed |

Route sizes at the final build: `/dashboard` 48.6 kB, `/me` 3.83 kB,
`/scan` 5.44 kB, `/qr` 3.63 kB, `/shifts` 4.52 kB, `/users` 3.14 kB,
`/branches` 2.22 kB, `/employees` 3.01 kB, `/attendance` 3.99 kB,
`/requests` 2.03 kB, `/reports` 1.61 kB, `/login` 2.81 kB.

## Role and route matrix

- Admin: dashboard, attendance, employees, branches, users, self-service,
  requests, reports, QR, shifts, scan, offline, manifest, and service
  worker all reachable; `/` redirects to `/dashboard`.
- Employee: dashboard redirects to `/me`; `/me`, `/scan`, and `/offline`
  reachable. Employee directory, branches, users, requests, reports, QR,
  shifts, and `/attendance` are redirected or API-denied.
- Anonymous: `/login`, `/offline`, manifest, and service worker reachable;
  `/`, `/dashboard`, and `/me` redirect to `/login`.
- API authorization: employee directory/user/branch/shift/QR endpoints
  return `403`; employee self-service endpoints are self-scoped with zero
  foreign rows.

## Visual evidence

Checked in the running production build at `http://localhost:3100`.

### Shell and dashboard — English, 1440×900

- Body background `rgb(5, 8, 13)`; panels `rgb(11, 18, 26)`; borders
  `rgb(26, 38, 51)`; cyan primary `rgb(34, 211, 238)` with dark label
  `rgb(4, 18, 26)`.
- Sidebar 264 px on the inline start; topbar 68 px; content 1176 px;
  no horizontal overflow (`scrollWidth 1430` for a 1440 viewport).
- Page title uses Space Grotesk at 45.6 px and light ink
  `rgb(232, 243, 250)`.
- Wordmark renders `WORKFORCE / OS` with a cyan slash and muted mono OS
  suffix; it derives from `messages.common.appName`, so no new strings
  were added.
- Six KPI tiles, three panels, the donut, the worked-hours trend, and a
  dense attendance table all render. KPI cards measured 353×111 px at
  1440 px; the table measured 1040×442 px.
- Table headers and badges resolve to IBM Plex Mono at 10 px; body text
  resolves to Inter.

### Employees — English, 1440×900

- Page header, count badge, cyan “Add employee” action, one panel, and a
  seven-row dense table.
- Status badges are mono, outlined, green for active.
- Table headers are mono uppercase; no horizontal overflow.

### Attendance — English, 1440×900

- Four stat tiles (258×110 px), the record-event panel with two fields,
  a cyan “Record” action, and a seven-row live table.
- Page scroll height 1206 px; no horizontal overflow.

### Reports — English, 1440×900

- Filter panel with date range, branch, employee, and show/export
  actions.
- Six report totals (rows, present, late, absent, missing checkout,
  total worked) and a dense report table.
- No horizontal overflow.

### Branches — English, 1440×900

- Two branch cards (539×288 px each), three department chips, two cyan
  icon chips, mono department-count badges, edit/manage actions, and
  graphite card surfaces (`rgb(11, 18, 26)`). No horizontal overflow.

### Users — English, 1440×900

- Two-row account table (1050×144 px), mono role and active-status
  badges, manage actions, and a cyan “Create account” button
  (152×40 px). Mono table headers and badges resolve as expected.

### Requests — English, 1440×900

- Empty-state panel renders “No pending requests.” with the new count
  badge and dark surface. No pending rows exist in the demo data.

### Login — Arabic RTL

- At a 736 px preview width the split layout stacks: story 726×260 px,
  form panel 726×435 px, card 430×359 px.
- Body resolves to Noto Sans Arabic; title color is light ink; input
  borders use the darkened control token; the primary button is cyan
  with dark text.
- The access-reader visual is served from `/attendance-reader.webp`.

### Shifts — French, 1440×900

- The setup page uses two 531.8 px columns inside a 1082 px area.
  The create panel measured 532×641 px, the assign panel 532×318 px,
  with four panels total, 12 form fields, two shift rows, and seven
  assignment rows. Badges and table headers resolve to IBM Plex Mono;
  no horizontal overflow.

### French LTR

- At `/users`, `lang="fr"`, `dir="ltr"`, body resolves to Inter, the
  page title reads “Comptes utilisateurs”, and navigation reads
  “Tableau de bord”. The same dark shell, mono labels, and cyan accents
  render without layout changes.

### Responsive and RTL

- At 736 px the sidebar is off-canvas/hidden, the topbar remains a
  single row, KPI cards collapse to three columns, and tables scroll
  horizontally.
- Arabic RTL renders the sidebar on the right and the content on the
  left; display and mono slots fall back to Noto Sans Arabic.
- Logical properties are used for the active rail, decorations, and
  drawer edges.

## Accessibility checklist

- Skip link, visible cyan `:focus-visible` ring, and logical RTL/LTR
  properties.
- Native modal drawers with labels, close buttons, Escape/backdrop
  close, focus trapping, and body-scroll lock.
- `Field` links hints/errors to controls with `aria-invalid` and
  `aria-describedby`; icon-only controls have labels.
- Table captions and scoped headers; status is text + dot/icon, never
  color alone.
- `prefers-reduced-motion` disables transitions, stagger, hero sweep,
  scanner line, spinner, and hover transforms.
- Dense controls use 32–40 px heights; drawers and mobile use 44 px
  targets.

## PWA and fonts

- Manifest background/theme `#05080d`; icons recolor to near-black with
  a cyan border and light W glyph.
- Service-worker cache bumped to `workforce-os-v3`; older
  `workforce-os-*` caches are deleted on activation.
- Inter and Noto Sans Arabic remain vendored; Space Grotesk variable and
  IBM Plex Mono 400/500/600 are added under `apps/web/app/fonts/` with
  OFL texts. Builds do not fetch Google Fonts.
- `next/font/local` exposes `--font-inter`, `--font-noto-arabic`,
  `--font-space-grotesk`, and `--font-plex-mono`.

## Known limitations

- Screenshot and computed-style capture is intermittent in this
  environment due to the auto-mode safety classifier. Screenshots were
  captured for login, dashboard, employees, attendance, requests, and
  reports; other pages were verified by route statuses, shared
  primitives, and CSS review. Where capture failed, DOM geometry,
  computed styles, builds, tests, and the route matrix are the evidence.
- A stale `ChunkLoadError` for the `/offline` page chunk appeared in the
  console history. The built chunk
  `/_next/static/chunks/app/offline/page-7e5be865a794a579.js` exists and
  returns HTTP 200; this is consistent with a cached pre-rebuild page or
  service worker entry. A clean browser profile or SW/cache clear is
  recommended before handover.
- Camera access was not exercised with live hardware; the camera
  lifecycle code is preserved and its unit tests pass.
- Interactive mutation flows were not browser-clicked; their endpoint
  contracts and payloads are unchanged and covered by the API regression
  suite.
- Pre-existing dependency audit findings remain outside this visual
  phase.
