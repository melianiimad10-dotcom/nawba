# Cloud Deployment — Render (review)

Status: **configuration prepared, no cloud resources created.**
Date: 2026-11-10.

This document is the reviewable deployment proposal for Nawba.
The provider default is Render because it supports a Node monorepo,
managed PostgreSQL, private database networking, health checks, and
pre-deploy commands without adding Dockerfiles or a CI pipeline. Nothing
here has been applied to a cloud account.

## 1. Provider decision

| Option | Fit | Decision |
|---|---|---|
| Render (all-in-one) | API + Next.js + PostgreSQL in one workspace; native Node; private DB URL; `preDeployCommand`; Frankfurt region close to Algeria | **Default** |
| Vercel + Render | Vercel hosts Next.js; Render hosts API and PostgreSQL; more moving parts and cross-provider CORS | Alternative, not selected |
| Railway | Viable Node/PostgreSQL platform, but no existing config and less predictable usage pricing for this review | Not selected |

Region: **Frankfurt** for all resources (lower latency to Algeria than
Oregon/Virginia; confirm the owner's preference).

> Frontend target update: the Next.js frontend can be hosted on Vercel
> instead of the `workforce-web` Render service. The NestJS API and
> PostgreSQL remain on Render. See
> [Vercel deployment](VERCEL_DEPLOYMENT.md). Removing `workforce-web`
> reduces the estimate by $7/month.

## 2. Topology and cost

| Resource | Render plan ID | Monthly list price |
|---|---|---|
| API web service (`workforce-api`) | `0.5c-512mb` | $7 |
| Web service (`workforce-web`) | `0.5c-512mb` | $7 |
| PostgreSQL 16 (`workforce-db`) | `0.1c-256mb` | $6 |
| Database storage | $0.30/GB/month | ~$0.30 for 1 GB |
| Bandwidth (Hobby workspace) | 5 GB included | $0.15/GB overage |
| **Estimated base** | | **~$20.30/month** |

This is an estimate before tax, custom domain, extra storage, or
bandwidth overage. Render changed prices in 2026; verify the live
checkout before approving. A free preview is possible but **not
production-safe**:

- free web services spin down after 15 minutes idle and cold-start in
  about a minute;
- the free PostgreSQL database has 1 GB, expires 30 days after creation
  (14-day grace), and has **no backups**;
- `preDeployCommand` is not available on free web services, so
  migrations need another controlled path.

The blueprint uses paid plans because migrations and backups are part of
the production requirement.

## 3. Prerequisites and current blockers

- **No Git repository or remote exists in this folder.** `git
  rev-parse` reports “not a git repository”. Render Blueprint deployment
  requires a GitHub/GitLab repository connected to Render. This is the
  first blocker to clear.
- **No CI workflow exists** (`.github/` is absent). Render auto-deploys
  on commit; a future CI pipeline is optional.
- **No Dockerfile, `render.yaml`, `railway.json`, `vercel.json`, or
  `Procfile` existed** before this proposal. The native Node runtime is
  used instead of Docker.
- Render account, workspace owner, billing method, and Git provider
  access are required.
- Owner approval is required for the paid plan, region, custom domain,
  backup retention, and initial organization/admin data.

## 4. Blueprint

The concrete file is [`render.yaml`](../render.yaml). It declares:

- `workforce-api`: Node web service, Frankfurt, `0.5c-512mb`, health
  check `/api/health/ready`, build shared → Prisma client → Nest, run
  `npx prisma migrate deploy` before start, start
  `node apps/api/dist/main.js`.
- `workforce-web`: Node web service, Frankfurt, `0.5c-512mb`, health
  check `/login`, build shared → Next.js, start
  `cd apps/web && npx next start -H 0.0.0.0 -p $PORT`.
- `workforce-db`: managed PostgreSQL 16, `0.1c-256mb`, private-only
  access (`ipAllowList: []`).

Both services use the repository root (no `rootDir`) because they import
the `packages/shared` workspace. `buildFilter` limits redeploys to the
relevant paths.

If Render no longer offers PostgreSQL 16 in the chosen region, select a
supported major version and re-verify the Prisma migrations before
applying.

## 5. Environment variables

| Variable | Service | Source in `render.yaml` | Secret | Notes |
|---|---|---|---|---|
| `DATABASE_URL` | API | `fromDatabase: workforce-db` / `connectionString` | Yes | Internal Render URL; never in Git. |
| `JWT_SECRET` | API | `generateValue: true` | Yes | Render generates a 256-bit value; app requires 32+ characters. Rotation invalidates sessions and every authenticator: only recovery codes still work. |
| `QR_TOKEN_SECRET` | API | `generateValue: true` | Yes | Separate QR signing secret; app requires 32+ characters. |
| `NODE_ENV` | API, web | literal `production` | No | Enables secure cookies/HSTS and blocks the demo seed. |
| `TRUST_PROXY` | API | literal `true` | No | Render terminates TLS and sets forwarded headers. |
| `CORS_ORIGIN` | API | `sync: false` | No | Exact web origin, e.g. `https://<web-host>`; no trailing slash. Comma-separated if more origins are needed. |
| `WEB_APP_URL` | API | `sync: false` | No | Same exact web origin; used to build branch QR scan links. |
| `API_URL` | Web | `sync: false` | No | Exact API origin, e.g. `https://<api-host>`; no `/api` suffix. |
| `JWT_EXPIRES_IN` | API | literal `3600` | No | JWT lifetime in seconds. |
| `QR_TOKEN_TTL_SECONDS` | API | literal `300` | No | Clamped by the app to 60–3600. |
| `LOGIN_RATE_LIMIT_MAX` | API | literal `10` | No | Per-IP attempts per window; in-memory. |
| `LOGIN_RATE_LIMIT_WINDOW_SECONDS` | API | literal `60` | No | Rate-limit window. |
| `NODE_VERSION` | API, web | literal `24` | No | Matches the verified local Node 24 runtime. |
| `PORT` | Both | Render-provided | No | Do **not** set; Render forwards traffic to this port (default 10000). |
| `BOOTSTRAP_*` | API | one-off shell/env only | Mostly yes | See §8; remove after the first run. |
| `ALLOW_DEMO_SEED` | — | **do not set** | — | The demo seed refuses production; never enable it. |
| `DEMO_DATABASE_URL` | — | **do not set** | — | Demo/local only. |
| `SEED_ADMIN_*`, `SEED_EMPLOYEE_*`, `SEED_ORGANIZATION_NAME` | — | **do not set** | — | Demo seed only. |
| `NEXT_PUBLIC_API_URL` | — | not used | — | The web app calls the API server-side through `API_URL`. |

A self-hosting template is in
[`.env.production.example`](../.env.production.example).

## 6. URL/CORS order

The two service URLs are not known until Render creates the services.
Do this in order:

1. Apply the Blueprint and capture the assigned URLs:
   - API: `https://<api-host>`
   - Web: `https://<web-host>`

   If Render suffixes a host because the name is already taken, use the
   actual assigned host in all three variables.
2. On `workforce-api`, set:
   - `CORS_ORIGIN=https://<web-host>`
   - `WEB_APP_URL=https://<web-host>`
3. On `workforce-web`, set:
   - `API_URL=https://<api-host>`
4. Redeploy both services. The API fails closed when `CORS_ORIGIN` is
   unset; the web app defaults to `http://localhost:3001` until
   `API_URL` is set.
5. If a custom domain is added later, update all three values to the
   final public origins and redeploy.

No trailing slash. Do not append `/api` to `API_URL` or `WEB_APP_URL`.

## 7. Database and migrations

- Managed PostgreSQL 16, private-only. Render injects the internal
  `DATABASE_URL`.
- Seven migrations are present: `0001_init` through
  `0007_qr_off_shift_result`.
- `preDeployCommand: npx prisma migrate deploy` runs automatically on
  every API deploy (paid plan).
- Manual fallback in the Render Shell:
  ```bash
  npx prisma migrate status
  npx prisma migrate deploy
  ```
- Never run `prisma migrate dev` in production.
- Never run `npm run prisma:seed` in production; it refuses when
  `NODE_ENV=production` and requires `ALLOW_DEMO_SEED=true`. It also
  creates demo employees and attendance data, which must not enter
  production.
- Migrations are forward-only; take a database backup/PITR point before
  a deploy that changes schema.

## 8. First administrator bootstrap

A fresh database after migrations has the tables but **no organization,
roles, permissions, or admin user**. The demo seed cannot be used in
production. Use the guarded one-off script
[`scripts/bootstrap-production.mjs`](../scripts/bootstrap-production.mjs).

### Required owner inputs

| Input | Notes |
|---|---|
| Organization name | Legal/display name, 2–120 characters. |
| Organization timezone | Default `Africa/Algiers`. |
| Organization language | `ar`, `fr`, or `en`; default `ar`. |
| First branch name | 2–120 characters. |
| First branch address | Optional, up to 255 characters. |
| Admin full name | 2–160 characters. |
| Admin email | Owner-supplied; becomes the first login. |
| Admin temporary password | 12–128 characters, owner-supplied. Never commit, print, or send in chat. |

### What it creates

- The organization and first branch.
- Six roles: `super_admin`, `company_admin`, `branch_manager`,
  `hr_manager`, `accountant`, `employee`.
- Eight permissions attached to `super_admin`:
  `organizations:manage`, `branches:manage`, `departments:manage`,
  `employees:manage`, `employees:read`, `attendance:manage`,
  `attendance:read`, `audit:read`.
- One active super administrator linked to the first organization.
- It is idempotent; it does not reset an existing user's password or
  create demo data.

### Run

After migrations, in the API Render Shell (or a controlled local shell
pointed at the production database):

```bash
BOOTSTRAP_CONFIRM=YES \
BOOTSTRAP_ORGANIZATION_NAME="<organization>" \
BOOTSTRAP_ORGANIZATION_TIMEZONE="Africa/Algiers" \
BOOTSTRAP_ORGANIZATION_LANGUAGE="ar" \
BOOTSTRAP_BRANCH_NAME="<first branch>" \
BOOTSTRAP_BRANCH_ADDRESS="<optional address>" \
BOOTSTRAP_ADMIN_FULL_NAME="<admin name>" \
BOOTSTRAP_ADMIN_EMAIL="<admin email>" \
BOOTSTRAP_ADMIN_PASSWORD="<owner-supplied password>" \
node scripts/bootstrap-production.mjs
```

Then remove every `BOOTSTRAP_*` value from the service. Log in, change
the temporary password, and create the remaining branches, departments,
employees, shifts, and user accounts through the application.

## 9. Deployment sequence

1. Review this document and the cost estimate; approve provider, plan,
   region, domain, and backup policy.
2. Initialize Git and push to a GitHub/GitLab repository (currently
   absent):
   ```bash
   git init
   git add .
   git commit -m "Prepare Nawba cloud deployment"
   git remote add origin <repository-url>
   git push -u origin main
   ```
   `.env`, `.next`, `dist`, and `node_modules` are ignored.
3. In Render: **New → Blueprint → connect the repository → apply**.
   Render creates the database and both services.
4. Fill the `sync:false` variables with the exact URLs from §6.
5. Wait for the API build and `prisma migrate deploy` to succeed.
6. Run the first-administrator bootstrap from §8, then remove the
   bootstrap variables.
7. Add a custom domain (optional); update `CORS_ORIGIN`, `WEB_APP_URL`,
   and `API_URL` to the final origins.
8. Configure database backups/PITR and record the RPO/RTO decision.

## 10. Post-deploy verification (manual)

These are manual checks, not an automated test suite:

- `GET https://<api-host>/api/health` → 200.
- `GET https://<api-host>/api/health/ready` → 200 and `database: "up"`.
- `GET https://<web-host>/login` → 200 over HTTPS.
- Log in with the bootstrap admin; change the password.
- Create a branch, department, employee, shift assignment, and QR code;
  perform one scan.
- Confirm the demo seed was not run and no demo employees exist.
- Confirm security headers, secure cookie, CORS origin, and rate-limit
  behavior.
- Confirm a PostgreSQL backup/PITR point exists; run a restore drill into
  a separate database before go-live.

## 11. Backups, rollback, security

- Render PostgreSQL paid plans provide a PITR window (3 days on Hobby,
  7 days elsewhere according to the pricing page); confirm the retention
  in the workspace. Free databases have no backups.
- Before schema-changing deploys, record a PITR point or dump.
- Rollback: redeploy the previous commit and restore the database only
  if a migration cannot be reversed safely. Migrations are
  forward-only.
- Secrets live only in Render environment variables (`generateValue` or
  `sync:false`). Never commit `.env` or paste secrets into logs/chat.
- Rotate `JWT_SECRET` through Render and restart the API; existing JWTs
  become invalid. Rotate `QR_TOKEN_SECRET` separately if QR tokens are
  compromised.
- `ipAllowList: []` keeps the database private. Add an explicit IP only
  for a controlled migration/restore.
- Login rate limiting is in-memory per API instance; a multi-instance
  deployment needs distributed rate limiting.
- MFA, refresh-token rotation, email/SMS delivery, and production
  backup/restore drills remain open.

## 12. Open decisions / information needed

1. Approve Render, the paid plan (~$20/month), Frankfurt, and the
   billing owner.
2. Provide the Git repository URL and Render workspace access.
3. Provide the organization name, timezone, language, first branch, and
   first super-admin identity/password.
4. Decide custom domain and DNS ownership.
5. Decide backup retention, RPO, and RTO.
6. Decide the production data-retention and legal/privacy review for
   Algeria.
7. Decide whether a second API instance (and distributed rate limiting)
   is needed at launch.

## Sources

- [Render pricing](https://render.com/pricing) and
  [pricing markdown](https://render.com/pricing.md)
- [Render free-tier limits](https://render.com/docs/free)
- [Render Blueprint specification](https://render.com/docs/blueprint-spec)
- [Render Node version selection](https://render.com/docs/node-version)
- [Render web services / PORT binding](https://render.com/docs/web-services)
- [Render monorepo guidance](https://render.com/docs/monorepo-support)
- [Wiring services with `fromDatabase`](https://render.com/tutorials/postgres-on-render/wiring-with-fromdatabase)
