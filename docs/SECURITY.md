# Security and Privacy

Status: Foundation, attendance, workforce workflows, authorization, and
QR attendance hardening implemented. Production hardening and legal review
are still pending.

## Implemented

- JWT Bearer authentication with expiry from `JWT_EXPIRES_IN`.
- The web app stores the JWT in an HttpOnly, SameSite=Lax cookie; browser
  JavaScript never reads it.
- Passwords hashed with bcryptjs; no plaintext credentials stored.
- `JwtAuthGuard` re-reads the live user, status, roles, and
  `tokenVersion` on every request.
- Logout increments `User.tokenVersion`; previously issued tokens are
  rejected before expiry. The web logout route calls the API before
  clearing the cookie.
- `RolesGuard` is default-deny: every handler needs explicit `@Roles`
  metadata, and routes without policy metadata are rejected.
- Explicit role-to-scope resolver:
  - `super_admin` → `global`
  - `company_admin`, `hr_manager`, `accountant` → `organization`
  - `branch_manager` → `branch`
  - `employee` → `self`
  - Unknown roles are denied; multi-role users receive the highest
    explicit scope.
- Tenant-bound role assignments:
  - `UserRole.organizationId` is required and references `organizations`.
  - Login and the guard ignore role rows assigned outside the user's
    organization.
- Record-level self-scope: employees can read only their own profile and
  attendance; employee directory and branch attendance are blocked.
- Organization/branch/employee reads are enforced server-side; branch and
  department read endpoints exclude employee accounts.
- Branch-scoped roles without a branch are denied instead of falling back
  to organization-wide data.
- Employee and department creation validate that referenced branches and
  departments belong to the same organization/branch.
- Employee directory responses are paginated and use an explicit select;
  page size is capped at 100.
- Organization reads are limited to authorized branches: branch managers
  receive only their own branch.
- Web mutations validate same-origin requests (`Origin` /
  `Sec-Fetch-Site`) as CSRF defense-in-depth.
- CORS fails closed when `CORS_ORIGIN` is unset.
- Web security headers: CSP, HSTS, frame denial, nosniff, referrer
  policy, and permissions policy with `camera=(self)` for the
  same-origin scanner. API also sets nosniff, frame denial, referrer,
  permissions, and production HSTS.
- Camera scanning: permission is requested only after an explicit user
  click; frames are decoded locally in the browser, never recorded or
  uploaded; tracks stop on scanner close, unmount, page hide, or a
  successful decode. Manual token entry remains available when camera
  access is denied or unavailable.
- Render deployment proposal: secrets are provider-managed environment
  variables, PostgreSQL is private-only, and the demo seed is never
  enabled in production. See [Cloud deployment](CLOUD_DEPLOYMENT.md).
- Vercel frontend proposal: the web project receives only `API_URL`;
  no database, JWT, QR, or seed secret is added there. `.vercelignore`
  excludes env files and local database artifacts from CLI uploads.
  See [Vercel deployment](VERCEL_DEPLOYMENT.md).
- `GET /api/health/ready` verifies PostgreSQL connectivity; `/api/health`
  remains the liveness probe.
- JWT startup validation rejects short or placeholder secrets. Rotate the
  existing local secret with `npm run rotate:jwt`.
- The demo seed refuses production or missing `ALLOW_DEMO_SEED=true` and
  refreshes stored password hashes when seed passwords change.
- Migration `0003_session_and_tenant_roles` adds `users.token_version` and
  tenant-bound `user_roles.organization_id`; it is applied to the demo
  database and the columns, backfill, foreign key, and index are verified.
- Account lifecycle:
  - Five failed logins lock an account for 15 minutes; successful login
    clears the counter and records `lastLoginAt`.
  - Unknown accounts still perform a dummy bcrypt comparison.
  - Admin-issued password-reset tokens are SHA-256 hashed, expire after 60
    minutes, and are single-use.
  - Change-password and reset-confirmation increment `tokenVersion` to
    revoke existing sessions.
  - User management is limited to `super_admin` and `company_admin`;
    `company_admin` is restricted to its organization.
  - Users cannot deactivate themselves or change their own roles.
- Login rate limiting:
  - Per-IP in-memory sliding window, default 10 attempts per 60 seconds.
  - Configurable with `LOGIN_RATE_LIMIT_MAX` and
    `LOGIN_RATE_LIMIT_WINDOW_SECONDS`.
  - `TRUST_PROXY=true` enables Express trusted-proxy IP resolution behind
    a controlled reverse proxy.
- Migration `0004_account_lifecycle` adds lockout fields and the
  password-reset token table; it is applied to the demo database and the
  columns, table, foreign key, index, and Prisma migration record are
  verified.
- Workforce workflows:
  - Server-enforced self, branch, organization, and global scopes.
  - Correction approval preserves the original event and creates a new
    manual event.
  - Leave approval increments used days transactionally.
  - Audit rows for profile edits, corrections, leave, overtime, and
    decisions.
  - Database triggers reject `UPDATE`/`DELETE` on `attendance_events` and
    `audit_logs`.
- QR attendance:
  - HMAC-SHA256 signed tokens with a 60–3600 second TTL; only the token id
    and expiry are stored.
  - Replayed, expired, disabled, wrong-branch, duplicate, and
    invalid-sequence scans are rejected and recorded.
  - Client request IDs make scan retries idempotent.
  - Signed tokens are never stored or returned in scan history.

## Pending

- Distributed rate limiting across multiple API instances (the in-memory
  limiter is per process).
- Optional MFA for administrators.
- Refresh-token rotation (logout revocation is implemented via
  `tokenVersion`).
- Backup and restore testing.
- Email or SMS provider for invitations and password reset; until then,
  use admin-issued single-use tokens.
- Employee privacy notices, retention policy, and Algerian legal review.
- Structured redacted logging, monitoring, and error tracking.
- CCTV and facial recognition remain out of MVP scope.

## Verification

- API tests: **27 suites, 226 tests passed**, including default-deny RBAC,
  unknown-role denial, tenant-bound role filtering, stale-token rejection,
  login lockout, password reset, employee self-scope, branchless denial,
  cross-tenant create checks, workflow scoping, audit writes, report
  exports, and QR token/scan outcomes.
- API production compile and typecheck passed.
- Web production build passed with **24 routes**.
- Prisma Client regeneration, six applied migrations, and both
  immutability triggers were verified on 2026-11-09.
