# Nawba UI Design System

## Current direction: presentation style (2027-01-02)

This section is the reference. It replaces the colours and fonts of the older
"Dark technical console" sections below, kept as history.

The interface follows the project presentation, itself inspired by iOS Liquid
Glass: soft blue light, translucent surfaces, rounded corners, generous space.
Visual comfort comes first: pages are ice-white, and midnight blue is kept for
one key element at a time.

| Element | Value | Used for |
| --- | --- | --- |
| `--deck-sky` | ice-white to soft lilac gradient | page background |
| `--deck-night` | soft midnight-blue gradient | key figure of the dashboard, 3D register |
| `--sidebar` | translucent white | menu |
| `--wos-brand-400` | `#1260e0` | primary actions, links, figures |
| `--wos-ink` / `--wos-muted` | `#081631` / `#4a5c80` | text |
| `.ops` tokens | midnight blue, in `app/ops.css` | control centre, presence screen, video |

- Manrope Bold for headings, figures and the wordmark; DM Sans for text; Noto
  Sans Arabic for Arabic. All self-hosted.
- `public/glass-clock.webp` is the cover picture of the presentation. It fills
  the sign-in page and the `/me` banner, and is mirrored for Arabic. It replaces
  the live map on the sign-in page; `MapScene` remains on `/control`.
- Inside ordinary pages and on `/nawba` and `/decouvrir`, `.ops` panels are
  light glass; only video, 3D and the full-screen control rooms are dark.
- Backdrop blur is limited to the sign-in caption, the phone menu, the top bar
  and dialogs. Tables and cards stay unblurred so they scroll smoothly.
- Green, amber and red stay reserved for statuses, always with a word.
- PWA: background and theme `#eaf1ff`, service-worker cache `nawba-v9`.
- Tokens live in `app/theme.css`; the shared look lives in the "Shared workspace
  styling" part of `app/nawba.css`.

## Direction

**Dark technical console.** The product now follows the engineering-
platform reference: near-black graphite surfaces, high-contrast type,
electric-cyan accents used sparingly, dense operational tables, and a
precise, instrument-like shell. The design is intentionally quieter than
a marketing page: hierarchy comes from type scale, mono labels, hairlines,
and data density rather than large shadows or decorative gradients.

Decisions in force:

- Dark-only theme. `color-scheme: dark`; no `[data-theme]` toggle.
- Electric-cyan accent (`#22d3ee` core) for actions, active navigation,
  data series, and focus rings. Graphite and white carry the layout.
- Space Grotesk for display headings and metrics; IBM Plex Mono for
  technical labels, table headers, badges, kickers, and keycaps; Inter
  and Noto Sans Arabic remain the body fonts.
- Dense console density: 12–14 px data type, compact rows, mono micro-
  labels, tabular numerals.
- Functional multicolor charts: cyan primary, emerald/amber/rose for
  semantic status.
- `lucide-react` for icons. No icon-font CDN.
- Hand-written CSS layers. No Tailwind, shadcn, Chart.js, or external
  runtime assets.
- Self-hosted fonts only; the CSP `font-src 'self' data:` is unchanged.
- Existing API, authentication, roles, workflows, attendance rules, and
  i18n strings are unchanged.

## Token contract

Canonical tokens live in `apps/web/app/theme.css`; every other layer
consumes them. Legacy aliases remain for page CSS that still uses
`--bg`, `--surface`, `--ink`, `--muted`, `--accent`, `--border`,
`--radius`, and `--shadow`.

| Group | Tokens |
| --- | --- |
| Typography | `--wos-font-sans`, `--wos-font-arabic`, `--wos-font-display`, `--wos-font-mono`, `--wos-text-xs` … `--wos-text-3xl` |
| Brand | `--wos-brand-50` … `--wos-brand-900`, `--wos-accent-contrast` |
| Semantic | `--wos-success`, `--wos-warning`, `--wos-danger`, `--wos-info`, `--wos-neutral` plus soft and border variants |
| Surfaces | `--wos-bg #05080d`, `--wos-bg-elevated #080d14`, `--wos-surface-1 #0b121a`, `-2 #0f1722`, `-3 #14202d`, `-4 #1a2937` |
| Text | `--wos-ink #e8f3fa`, `--wos-ink-2 #c3d4e2`, `--wos-muted #8496a8`, `--wos-muted-2 #617385` |
| Borders | `--wos-border #1a2633`, `--wos-border-strong #273849`, `--wos-control-border #33485c` |
| Glass | `--wos-glass-bg`, `--wos-glass-bg-strong`, `--wos-glass-border`, `--wos-glass-border-strong`, `--wos-glass-highlight`, `--wos-glass-tint` |
| Elevation | `--wos-shadow-xs/sm/md/lg`, `--wos-shadow-brand` |
| Radii | `--wos-radius-xs 6px` … `--wos-radius-2xl 18px`, `--wos-radius-pill` |
| Spacing | `--wos-space-1` … `--wos-space-12` |
| Layout | `--wos-sidebar-width 264px`, `--wos-content-max 1600px`, `--wos-topbar-height 68px` |
| Motion | `--wos-motion-fast/base/slow`, `--wos-ease`, `--wos-ease-out`, `--wos-stagger` |
| Charts | `--wos-chart-1` … `--wos-chart-6` |

Rules:

- Use tokens, not raw hex, in new UI.
- The page backdrop is a fixed 64 px cyan grid plus low-opacity radial
  glows. Panels use a 1 px border, an inner highlight, and a short cyan
  corner tick. Heavy blur is limited to the shell, dialogs, and drawers.
- Dense tables use solid surfaces, sticky mono headers, and a subtle
  cyan-tinted row hover.
- Status is never conveyed by color alone; include text and/or a dot.
- The QR quiet-zone frame stays white for scan reliability; the QR
  print stylesheet forces a light page.
- Arabic drops negative tracking and uses Noto Sans Arabic for display
  and mono slots.

## Typography

- Latin display: Space Grotesk variable, weights 300–700, tight tracking
  (`-0.03` to `-0.045em`), used for `h1`–`h4`, stat values, and the
  wordmark.
- Latin technical: IBM Plex Mono 400/500/600, used at 9–10 px with
  `0.1–0.14em` tracking for eyebrows, group labels, table headers, stat
  labels, badges, nav hints, keycaps, and timestamps.
- Body: Inter, 12–14 px, line-height 1.5–1.65.
- Arabic: Noto Sans Arabic for body, headings, and technical labels;
  Arabic line-height `1.7`, no negative tracking. Display and mono
  tokens fall back to Noto per `html[lang^="ar"]`.
- Metrics always use tabular figures.
- Fallbacks: Segoe UI Variable / Segoe UI / Tahoma / Arial.

## Primitives

The canonical layer is `apps/web/app/ui.css`; components live in
`apps/web/components/ui/`.

| Component | Purpose |
| --- | --- |
| `Button` | `primary` (cyan with dark label), `secondary` (graphite), `ghost`, `danger`; sizes `sm/md/lg`; loading state and icons |
| `ButtonLink` | anchor variant for links and downloads |
| `Badge` | mono uppercase soft/solid tone badges with optional dot |
| `Field` | mono label, hint, error, `aria-invalid`, `aria-describedby` via a render prop |
| `Panel`, `PanelHeader`, `PanelBody`, `PanelFooter` | graphite section shell with cyan corner tick |
| `PageHeader` | eyebrow, display title, description, meta, actions |
| `StatCard` | mono label, display value, hint, trend, tone, icon |
| `EmptyState` | icon, title, hint, action |
| `SegmentedControl` | real data filters only; `aria-pressed`, optional counts |
| `Drawer` | native `<dialog>` side panel, focus handling, Escape/cancel, backdrop click, scroll lock |
| `TableWrap`, `Table`, `TableToolbar` | dense data tables with sticky mono headers |
| `Avatar`, `IconChip` | identity and metric icon treatments |
| `BrandMark`, `BrandWordmark` | W monogram and `WORKFORCE / OS` wordmark derived from `messages.common.appName` |

## Shell components

- `app/(app)/sidebar.tsx` — dark grouped navigation, mono group labels,
  cyan active rail, focus/Escape/Tab handling, mobile overlay drawer, and
  body-scroll lock.
- `components/topbar.tsx` — mono kicker, contextual title, command
  trigger with keycap, inline language switcher, and user menu.
- `components/command-palette.tsx` — navigation-only `Ctrl/Cmd+K` page
  search; never queries backend data.
- `components/user-menu.tsx` — dark profile panel, workspace link, and
  logout.
- `app/shell.css` — sidebar, topbar, wordmark, nav, palette, user menu,
  and mobile shell.
- `app/(app)/qr/qr-link-actions.tsx` and
  `app/(app)/qr/qr-code-actions.tsx` — QR copy/download and
  refresh/disable actions.
- `app/qr.css` — QR cards, security note, filters, scan history,
  pagination, scanner frame, and light print styles.

Field usage example:

```tsx
<Field id="email" label="Email" error={error}>
  {(props) => (
    <input {...props} type="email" value={email} onChange={...} />
  )}
</Field>
```

Drawer usage requires a localized `closeLabel`; it never hardcodes copy.

## Page composition

- **Login** — split story panel with a cyan grid, glow, dark access-
  reader visual, display headline, feature chips, and a graphite form
  card with cyan primary action.
- **Dashboard** — restyled workday hero with the dark desk calendar,
  six KPI tiles, approval strip, donut and worked-hours panels, and the
  dense attendance table.
- **Attendance** — four stat tiles, record-event panel, and live table.
- **Employees** — header, add-employee drawer, dense directory table,
  status badges, and manage drawer.
- **Requests** — segmented pending tabs, count badges, decision notes,
  approve/reject controls, and empty state.
- **Reports** — filter panel, six totals, CSV/XLS exports, and a dense
  report table.
- **Branches** — branch cards, icon chip, department chips, edit and
  department drawers.
- **Users** — account table, role badges, create/manage drawers, and
  reset-token callout.
- **Shifts** — two-column setup panels, shift and assignment tables,
  active/ended badges.
- **QR codes** — stat tiles, security note, branch QR cards with white
  quiet zones, filters, scan history, and pagination.
- **Scan** — dark scanner panel with cyan frame corners and an animated
  scan line; manual token fallback.
- **Self-service** — workday hero, today card, stat tiles, tabbed
  history/leave/overtime/notifications panels, and drawer forms.
- **Offline, loading, error** — dark cards, skeletons, and alerts.

## Assets and PWA

- Vendored fonts: Inter, Noto Sans Arabic, Space Grotesk variable, and
  IBM Plex Mono 400/500/600. Sources and OFL texts live in
  `apps/web/app/fonts/`.
- PWA manifest background/theme `#05080d`.
- PWA icons use a near-black tile, cyan border, and light W glyph.
- Service-worker cache is `nawba-v6`; old `workforce-os-*`
  caches are deleted on activation.
- `viewport` metadata sets `themeColor #05080d` and `colorScheme dark`.

## Accessibility

- Target WCAG 2.2 AA.
- Cyan primary buttons use dark text (`#04121a`); cyan text on dark uses
  the 300/400 ramp.
- Visible `:focus-visible` ring is cyan with a 2 px offset.
- Dense controls stay at 32–44 px; 44 px targets are used in drawers and
  on mobile.
- `Field` links hints/errors to controls; drawings use native modal
  semantics; icon-only controls have labels.
- Tables keep captions and scoped headers; status always includes text.
- `prefers-reduced-motion` disables transitions, stagger, the hero sweep,
  scanner line, spinner, and hover transforms.

## RTL and i18n

- Logical properties (`inset-inline`, `margin-inline`, `text-align:
  start`) throughout; the sidebar rail and decorations mirror in RTL.
- Arabic is the default locale; verify Arabic first, then French and
  English.
- All visible strings continue to come from `ar.ts`, `fr.ts`, and
  `en.ts`. The wordmark derives from `messages.common.appName`; no new
  strings were introduced.
- Use `lib/format.ts` for dates/times with the organization timezone.

## Migration policy

1. The dark layers are the canonical implementation; no light-theme
   fallback ships.
2. Legacy class names remain so page markup did not need a rewrite.
3. Legacy aliases remain in `theme.css` until the last page removes
   them.
4. Duplicate `:root` blocks and light hardcoded surfaces were removed
   from `globals.css` and `glass.css`.
5. No API, auth, role, or workflow change is allowed in a visual phase.

## Verification

- Full monorepo build: shared, API, and web passed; web emitted 44 route
  entries (35 static pages).
- Root typecheck passed; API build passed.
- Web tests: 3 suites / 29 tests passed.
- API tests: 26 suites / 229 tests passed.
- Route/API matrix: 61/61 checks passed across admin, employee,
  anonymous, and self-scoped API responses.
- Browser evidence at 1440×900: dark `#05080d` body, `#0b121a` panels,
  cyan `#22d3ee` primary action, Space Grotesk 45.6 px page titles, IBM
  Plex Mono 10 px table headers/badges, 264 px sidebar, six KPI tiles,
  dense tables, and no horizontal overflow.
- Login, dashboard, employees, attendance, and requests were visually
  checked in English; Arabic RTL was checked on login and the shell.
- Screenshot capture is intermittent in this environment; computed
  styles, DOM geometry, route statuses, builds, and tests are the
  primary evidence. See `docs/UI_VERIFICATION.md`.

## Control surfaces (2026-12-23)

Live screens use the dark `.ops` theme (`app/ops.css`): the control centre,
the camera wall, the presence timeline, and the 3D view of the register.
Regular pages keep the light theme. The tone is sober: no characters, no
decoration that moves without data behind it.

| Surface | Page | What moves it |
| --- | --- | --- |
| `MapScene` | `/control` | Staffing per branch; each recorded event sends a wave from its branch. |
| `ChainScene` | `/ledger` | The verification result: a forged entry leaves the line and its links are cut. |
| Presence timeline | `/dashboard` | Punches of the day against the planned shifts. |
| Pay flow | `/payroll` | The real payroll engine. |

Rules:

- A status has a word beside its colour. A figure has one definition: the
  control centre and the dashboard share `dashboard/presence/model.ts`.
- A screen says when its data is stale. It never keeps showing "live".
- three.js loads only where a 3D scene is shown. Without WebGL the scene
  disappears and the same information remains as text.
- A pause button is always visible, its choice is remembered, and
  `prefers-reduced-motion` starts the scenes paused.
- Drawing stops when a scene is off screen or its tab is hidden. An idle scene
  is limited to about 32 frames per second, and a computer that cannot keep 24
  gets fewer pixels.
- The outline of Algeria comes from Natural Earth (public domain).
