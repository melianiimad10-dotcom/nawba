# Production Checklist

## Render deployment (proposed, not applied)

- [ ] Git repository connected to Render
- [ ] `render.yaml` reviewed and applied
- [ ] `CORS_ORIGIN`, `WEB_APP_URL`, and `API_URL` set to the exact
      Render origins
- [ ] `preDeployCommand` migrations completed
- [ ] Production bootstrap completed and `BOOTSTRAP_*` removed
- [ ] PostgreSQL private access and backups/PITR confirmed
- [ ] Demo seed not run in production

## Vercel frontend (proposed, not applied)

- [ ] Root Directory set to `apps/web`
- [ ] Include files outside the Root Directory enabled
- [ ] Framework Preset Next.js; Node.js Version 24.x
- [ ] Install/build commands loaded from `apps/web/vercel.json`
- [ ] `API_URL` set for Production and Preview
- [ ] Render `CORS_ORIGIN` and `WEB_APP_URL` updated to the Vercel origin
- [ ] `.env` and local database files excluded from CLI uploads
- [ ] No API secrets or `DATABASE_URL` in the Vercel web project

## Environment and secrets

- [ ] `NODE_ENV=production`
- [ ] Strong, unique `JWT_SECRET` configured outside Git
- [ ] `QR_TOKEN_SECRET` configured if QR attendance is enabled, or a
      strong shared `JWT_SECRET`
- [ ] `WEB_APP_URL` points to the public web origin used in QR scan links
- [ ] Production `DATABASE_URL` configured outside Git
- [ ] `CORS_ORIGIN` restricted to the real web origin
- [ ] `.env` not committed and not present in build artifacts
- [ ] API and web served over HTTPS
- [ ] Reverse proxy forwards the correct host/protocol headers

## Database

- [ ] `npx prisma migrate deploy` completes on a fresh database
- [ ] `npx prisma migrate status` reports up to date
- [ ] Backups scheduled and retention defined
- [x] Local restore drill completed with row-count parity
- [ ] Production restore drill completed with row-count and login checks
- [ ] Attendance/audit immutability triggers verified
- [ ] Tenant/foreign-key integrity checked with cross-organization tests
- [ ] Demo seed blocked in production

## Authentication and authorization

- [ ] Admin login works; employee login works
- [ ] Employee cannot access admin pages/APIs
- [ ] Employee cannot read another employee's profile or attendance
- [ ] Branch manager is limited to the assigned branch
- [ ] Inactive users are rejected before token expiry
- [ ] Logout revokes the token via `tokenVersion`
- [ ] Password reset tokens are single-use and expire
- [ ] Login lockout works; application-level per-IP rate limiting is
      configured behind the trusted proxy
- [ ] Optional MFA decision recorded

## Workforce workflows

- [ ] Check-in/check-out rejects duplicates and invalid sequences
- [ ] Late/early/missing-checkout calculations verified
- [ ] Correction approval preserves the original event
- [ ] Leave request/approval/balance flow verified
- [ ] Overtime request/approval flow verified
- [ ] Notifications created and marked read
- [ ] Audit rows created for sensitive actions
- [ ] QR codes refreshed/disabled only by authorized managers
- [ ] Replayed, expired, disabled, wrong-branch, duplicate, and
      invalid-sequence QR scans rejected and recorded
- [ ] Successful QR scans create immutable `source=qr` attendance events
- [ ] Off-shift QR scans return `off_shift` and create no attendance event
- [ ] QR administration and scan UI verified in the browser

## UI and i18n

- [ ] Arabic, French, and English switch correctly
- [ ] RTL/LTR layout has no horizontal overflow
- [ ] Login, dashboard, employees, attendance, users, /me, requests,
      reports load
- [ ] Empty, loading, and error states are present
- [ ] Destructive actions require confirmation
- [ ] Mobile/tablet/desktop layouts checked

## Branch and department management

- [ ] Branch edit restricted to company/super administrators
- [ ] Department create/edit restricted to branch managers and above
- [ ] Employee transfer validates the target branch and department
- [ ] Suspend/terminate revokes linked account sessions

## Shift management

- [ ] Shift CRUD respects branch and organization scope
- [ ] Assignments require the employee and shift to share a branch
- [ ] Ending an assignment preserves history
- [ ] `/shifts` verified for manager, HR, and administrator roles

## PWA and offline

- [ ] Manifest and service worker served with correct headers
- [ ] Offline fallback page renders without network
- [ ] Offline attendance actions queue and sync on reconnect
- [ ] Duplicate/replayed offline events are not duplicated server-side
- [ ] Pending-sync banner clears after synchronization

## Operations

- [ ] Health and readiness probes configured
- [ ] Structured logs and error tracking configured without secrets
- [ ] Uptime/alerting configured
- [ ] Backup/restore owner assigned
- [ ] Rollback procedure tested
- [ ] Support ownership and escalation path documented
- [ ] Legal/privacy review completed for Algerian requirements

## Go-live

- [ ] UAT sign-off
- [ ] Pilot branch successful
- [ ] Owner authorization recorded
- [ ] Production credentials rotated after handover
