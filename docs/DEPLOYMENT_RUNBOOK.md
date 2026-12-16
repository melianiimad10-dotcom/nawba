# Deployment Runbook

> The reviewed Render blueprint is documented in
> [Cloud deployment](CLOUD_DEPLOYMENT.md). This runbook remains the
> provider-neutral reference.

> For the Vercel frontend target, see
> [Vercel deployment](VERCEL_DEPLOYMENT.md). The NestJS API remains
> on Render in the current proposal.

## Prerequisites

- Node.js 24+
- npm 11+
- PostgreSQL 16
- A reverse proxy with TLS for production
- A strong `JWT_SECRET` (32+ random characters, never a placeholder)
- A dedicated production database and backup storage

## Environment

Required production variables:

```env
NODE_ENV=production
# Add the database user and password to this connection URL.
DATABASE_URL=postgresql://<host>:5432/<database>?schema=public
JWT_SECRET=<strong-random-secret>
JWT_EXPIRES_IN=3600
QR_TOKEN_SECRET=<strong-random-secret>   # optional; defaults to JWT_SECRET
QR_TOKEN_TTL_SECONDS=300
PORT=3001
CORS_ORIGIN=https://app.example.com
API_URL=https://api.example.com
WEB_APP_URL=https://app.example.com
```

Do not commit `.env`. Do not reuse the local demo database or demo
credentials.

## Build

```bash
npm ci
npm run prisma:generate
npm run build
```

## Database migrations

```bash
npx prisma migrate deploy
npx prisma migrate status
```

Migration `0005_workforce_workflows` adds corrections, leave, overtime,
notifications, audit enrichment, employee profile fields, and database
triggers that reject updates/deletes on attendance events and audit logs.

Migration `0006_qr_attendance` adds branch QR codes, token metadata, and
scan history. QR tokens are HMAC-signed; only token ids and expiry are
stored.

## First administrator

Use a one-time bootstrap procedure with a strong password. Do not run the
demo seed in production; it refuses when `NODE_ENV=production`.

## Start

```bash
node apps/api/dist/main.js
npm run start -w @nawba/web
```

Put both behind the reverse proxy. Terminate TLS at the proxy. Set
`CORS_ORIGIN` to the exact web origin; leave it unset to disable browser
CORS entirely.

## Health checks

- Liveness: `GET /api/health`
- Readiness: `GET /api/health/ready`

## Security checks

- `JWT_SECRET` is strong and not the placeholder.
- Cookies are `Secure` because `NODE_ENV=production`.
- `CORS_ORIGIN` lists only trusted origins.
- Web/API security headers are present.
- Demo seed is not run in production.
- Backups are configured and a restore drill has passed.
- Audit triggers exist on `attendance_events` and `audit_logs`.
- `QR_TOKEN_SECRET` (or the shared `JWT_SECRET`) is strong, and the QR
  token TTL is appropriate for the branch.
- QR scan history and audit rows contain no signed token values.

## Rollback

1. Stop traffic to the new release.
2. Restore the previous application build.
3. Restore the database from the pre-release backup if the migration
   cannot be reversed safely.
4. Re-run health checks and a login smoke test.
5. Record the incident and the exact rollback steps.

## Manual JWT rotation

```bash
npm run rotate:jwt
# restart the API after rotation; existing sessions are invalidated
```

Rotate immediately if a secret may have been exposed. Existing JWTs become
invalid when the secret changes.

## Production restrictions

- No production deployment without explicit owner authorization.
- No real employee data in demo or test environments.
- No secrets in Git, logs, screenshots, or chat.
