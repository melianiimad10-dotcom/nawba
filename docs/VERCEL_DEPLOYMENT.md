# Cloud Deployment — Vercel Frontend (review)

Status: **configuration prepared, not deployed.**
Date: 2026-11-10.

Target: host the real Next.js frontend on the existing Vercel project
`workforce-os-starter`, while the NestJS API and PostgreSQL remain on
Render (or another always-on Node/PostgreSQL host). This is the working
deployment path with the current architecture.

## 1. Current state

### Confirmed locally

- Monorepo: `apps/web` (Next.js 15), `apps/api` (NestJS), `packages/shared`
  (compiled workspace package), `prisma/`.
- Root `build` script builds shared → API → web; the web workspace has
  `next build`.
- The Next app is in `apps/web`, not at the repository root.
- No Git repository and no Git remote (`git rev-parse` fails).
- No Vercel CLI globally or locally, and no `.vercel/project.json` link.
- No `vercel.json` or `.vercelignore` existed before this preparation.
- `sources/` is absent; no local `*.dump`, `*.sqlite`, `*.db`, `*.backup`,
  or `*.bak` files were found.
- The root `.env` exists (values not read or printed); `.env.example` and
  `.env.production.example` are templates.
- The local preview on `http://localhost:3102` is still running; it is
  independent of Vercel.

### Reported by the owner, not independently verifiable without dashboard/CLI

- The existing Vercel project `workforce-os-starter` has a production
  deployment that returns **404**.
- It is **not connected to a Git repository**.
- It has **no environment variables**.

The 404 is consistent with the project being rooted at the repository
root or having no Next.js build output, but the exact project setting
cannot be confirmed from this machine.

## 2. Why the frontend-only path

Vercel is a strong host for the Next.js app. The NestJS API is a
long-running Nest application with `app.listen`, direct Prisma
connections, a private Render PostgreSQL database, and in-memory rate
limiting. Vercel Functions are request-scoped; deploying the current API
there would require architecture changes and a public pooled database.
Those changes are not part of this proposal and no database will be
created.

Therefore:

- **Vercel**: `apps/web` only.
- **Render**: `workforce-api` + `workforce-db`.
- The Vercel server-side code calls the Render API via `API_URL`.
- The browser never connects to PostgreSQL and never receives the JWT
  signing secret.

## 3. Vercel project settings

Apply these in **Project → Settings → Build and Deployment**:

| Setting | Value |
|---|---|
| Framework Preset | Next.js |
| Root Directory | `apps/web` |
| Include source files outside of the Root Directory in the Build Step | Enabled (required for `packages/shared` and the root lockfile) |
| Node.js Version | `24.x` |
| Install Command | From `apps/web/vercel.json` |
| Build Command | From `apps/web/vercel.json` |
| Output Directory | `.next` (Next.js default) |

Node 24 is chosen because the project was built and exercised on Node
24 locally and the Render API uses `NODE_VERSION=24`. Vercel also offers
22.x and 26.x; do not rely on the current root `engines.node: ">=20"`,
because Vercel resolves an unbounded range to the latest supported Node
(26.x). The root engine is pinned to `24.x` for deterministic builds.

## 4. `vercel.json`

The project-level file is
[`apps/web/vercel.json`](../apps/web/vercel.json):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "installCommand": "cd ../.. && npm ci --include=dev",
  "buildCommand": "cd ../.. && npm run build -w @workforce/shared && npm run build -w @workforce/web"
}
```

Why these commands:

- The Vercel Root Directory is `apps/web`, so commands start there.
- `..` access is allowed because files outside the Root Directory are
  included.
- `npm ci --include=dev` installs the workspace dev dependencies needed
  by Next.js and TypeScript.
- The shared package is built first because `@workforce/shared` resolves
  to `packages/shared/dist`.
- `outputDirectory` is omitted; the Next.js preset uses `apps/web/.next`.

Do not add `DATABASE_URL`, `JWT_SECRET`, or `QR_TOKEN_SECRET` to this
Vercel project. They belong to the API host only.

## 5. Environment variables

| Variable | Environment | Value | Secret |
|---|---|---|---|
| `API_URL` | Production | `https://<render-api-host>` | No |
| `API_URL` | Preview | `https://<render-api-host>` (or a staging API) | No |

- No `NEXT_PUBLIC_API_URL`: the web app calls the API server-side through
  `lib/api.ts`; the variable is not used.
- No database, JWT, QR, seed, or demo variables in the Vercel project.
- Vercel sets `NODE_ENV=production` for production deployments.
- The API URL must include `https://` and **must not** include `/api` or a
  trailing slash.

## 6. Render API settings required for Vercel

The API service remains on Render:

| Render variable | Set to |
|---|---|
| `CORS_ORIGIN` | The exact Vercel production origin, e.g. `https://<project>.vercel.app` |
| `WEB_APP_URL` | The same Vercel production origin; used in QR scan links |
| `API_URL` | Not a Render variable; this is the Vercel-side value |

Notes:

- The web server calls the API server-to-server, so browser CORS is not
  involved in normal page rendering. Set `CORS_ORIGIN` anyway for direct
  browser/API use and fail-closed consistency.
- Preview deployments have different origins. If previews must call the
  API directly from the browser, add them comma-separated to
  `CORS_ORIGIN`. Normal previews use the server-side proxy and only need
  `API_URL`.
- `WEB_APP_URL` is a single production origin; QR links from a preview
  deployment will point to production unless the value is changed for a
  staging API.
- The Render database remains private (`ipAllowList: []`); Vercel never
  connects to it. Only the Render API connects internally.

## 7. Secret and database-file exclusions

[`.vercelignore`](../.vercelignore) excludes:

- `.env`, `.env.*`, and nested `**/.env*` files;
- `.vercel/`, `.claude/`, `.vscode/`;
- `node_modules/`, `.next/`, `dist/`, `coverage/`;
- `*.dump`, `*.sqlite`, `*.sqlite3`, `*.db`, `*.backup`, `*.bak`,
  `pgdata/`, `backups/`;
- `sources/` (currently absent; it is not touched by this preparation);
- logs and OS files.

Important limits:

- `.vercelignore` filters **Vercel CLI uploads**. It is not a substitute
  for `.gitignore` or Vercel Environment Variables. If Git is connected
  later, `.env` must remain untracked (it already is) and real values must
  live in Vercel’s environment settings.
- A project-level `.vercelignore` would take precedence over the root
  fallback; if one is added under `apps/web`, it must repeat these
  exclusions.
- No local/demo database artifacts were found. The patterns are
  future-proofing, not a claim that such files exist.

## 8. Fixing the 404

The production 404 cannot be confirmed without dashboard access. The
likely cause is that the project is not rooted at `apps/web` or has no
Next.js production output. To fix:

1. Set Root Directory to `apps/web`.
2. Enable “Include source files outside of the Root Directory”.
3. Set Framework Preset to Next.js and Node.js Version to 24.x.
4. Confirm the install/build commands from `apps/web/vercel.json`.
5. Set `API_URL` for Production and Preview.
6. Create a new deployment (do not reuse the old root-level build).

## 9. CLI state and deployment commands (not executed)

Vercel CLI is **not installed** globally or in the repository, and the
project is not linked locally. No deployment was performed.

When approved, the CLI path without Git is:

```bash
# from the repository root
npm install -g vercel
vercel login
vercel link                    # select workforce-os-starter
vercel env add API_URL production
vercel env add API_URL preview
vercel --prod
```

Notes:

- Do not paste secret values into commands that are logged. `API_URL` is
  not secret; the Vercel dashboard is also acceptable.
- `vercel` reads the project Root Directory setting. If the project is
  not rooted at `apps/web`, fix the setting before deploying.
- No Git connection is required for a CLI deployment, but there is no
  automatic deployment on push until Git is connected (not part of this
  task).
- A CLI deployment does not fix the existing production deployment by
  itself; the project settings must be corrected first.

## 10. API on Vercel — feasibility

**Not recommended with the current architecture.** The blockers are:

1. `apps/api/src/main.ts` calls `app.listen`; Vercel Functions are
   request-scoped. A serverless adapter would need `app.init()`, a cached
   Express handler, and route rewrites.
2. The API uses direct Prisma connections. The current Render PostgreSQL
   is private-only (`ipAllowList: []`); Vercel cannot reach it. A public,
   pooled PostgreSQL (or Prisma Accelerate) is required.
3. Login rate limiting is in-memory per API instance; serverless
   instances invalidate that guarantee.
4. Migrations currently run through Render’s `preDeployCommand`; Vercel
   has no equivalent pre-deploy hook. Migrations would need an external
   controlled job.
5. NestJS serverless cold starts, function bundle limits (250 MB), and
   Prisma engine packaging add risk. NestJS documentation notes that a
   monolithic application as a serverless function rarely makes sense.

If this path is later approved, the required changes are:

- a separate Vercel project rooted at `apps/api`;
- a public pooled PostgreSQL and `DATABASE_URL`;
- a handler entry point using `app.init()` and a cached server;
- external migrations;
- distributed rate limiting;
- Vercel-specific `JWT_SECRET`, `QR_TOKEN_SECRET`, `CORS_ORIGIN`, and
  `WEB_APP_URL`;
- a build that runs `prisma generate` and `nest build`.

No API Vercel config or database was created in this preparation.

## 11. Exactly what is still needed

1. **Approve the target architecture**: Vercel frontend + Render API/DB.
2. **A live API URL**: the Render blueprint is review-only and has not
   been applied, so there is no API host for `API_URL` yet.
3. **Vercel project settings access**: Root Directory `apps/web`, include
   files outside root, Next.js preset, Node 24.x, install/build commands.
4. **Vercel CLI or dashboard access**: install/login/link the CLI, or use
   the dashboard; the CLI is currently absent.
5. **`API_URL` environment variable** in Vercel Production and Preview.
6. **Render updates**: `CORS_ORIGIN` and `WEB_APP_URL` pointing at the
   Vercel production origin.
7. **A new deployment** after settings are corrected; the current 404
   deployment should not be promoted.
8. **Optional Git connection** for automatic deployments — explicitly not
   part of this task.
9. **Optional custom domain/DNS** and any team/plan decisions.
10. **No database creation, no API-on-Vercel migration, and no secret
    values** are required for the frontend-only path.

## 12. Verification that was not run

No test suite, build, typecheck, Vercel deployment, Git connection,
database creation, or remote API call was performed. The local preview
remains running on `http://localhost:3102`.

## Sources

- [Vercel monorepos](https://vercel.com/docs/monorepos)
- [Vercel monorepo FAQ — Include source files outside Root Directory](https://vercel.com/docs/monorepos/monorepo-faq)
- [Vercel — Configuring a build](https://vercel.com/docs/builds/configure-a-build)
- [Vercel — `vercel.json` reference](https://vercel.com/docs/project-configuration/vercel-json)
- [Vercel — Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel — Exclude files with `.vercelignore`](https://vercel.com/docs/deployments/vercel-ignore)
- [Vercel — `vercel deploy` CLI](https://vercel.com/docs/cli/deploy)
- [Vercel — Using Express with Vercel](https://vercel.com/guides/using-express-with-vercel)
- [NestJS — Serverless](https://docs.nestjs.com/faq/serverless)
