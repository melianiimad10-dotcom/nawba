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
  - Per-address in-memory window for sign-in, per account for signed-in
    password actions, default 10 attempts per 60 seconds.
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

- Attendance proof:
  - Hash chain written by a database trigger, append-only.
  - Receipts and checkpoints signed with Ed25519. The key derives from
    `LEDGER_SIGNING_KEY`, or from `JWT_SECRET` when it is unset.
  - Receipts hold identifiers and timestamps, never a name. Free text is
    stored as a digest.
  - Rewriting the whole chain, or cutting its end, is only revealed by a
    receipt or checkpoint kept outside the server.
- Second factor (migration `0014_account_security`):
  - TOTP, RFC 6238, optional for every account. The secret is encrypted with
    AES-256-GCM under a key derived from `JWT_SECRET`.
  - Each code works once, also when two requests arrive together. A wrong code
    counts toward the account lockout.
  - Eight single-use recovery codes, stored as SHA-256 digests.
  - Enabling it signs out the other devices. Turning it off needs the password
    and a code. Both are written to the audit log.
- Device sessions: every token names a session that can be revoked alone. The
  list stores the browser and system names, never the network address.
- Automatic backups in the box: AES-256-CBC with an HMAC-SHA256 checked before
  decryption, read back after writing. The key is in `docker/.env.box`.
- Server status is limited to `super_admin` and exposes figures only.
- Internal review of 24 December 2026, by an automated reviewer, not a certified
  audit. Fixed, each with a test in `security-review.integration.ts`:
  - a request can be decided only once, also by two managers together;
  - branch managers and HR cannot decide on their own request. A company
    administrator still can, and it is audited;
  - in the same way, they cannot type their own punches, mark themselves present
    in the roll call, or note a reason for their own absence;
  - a punch typed by a manager is always sealed as `manual`, never in advance;
  - the five attempts are reserved before the password check;
  - changing a password closes older reset links; account administration is
    audited, and the person is told about a reset;
  - in the box, the API uses a database account that owns no table and cannot
    change the append-only registers.
- Access register: opening one employee's profile, HR item history or payslips
  is recorded before the data is returned ([limits](FILE_ACCESS.md)).
- Payslips: append-only version history, and amounts locked by the database
  after approval.

- Live cameras:
  - No recording, no sound requested, no face recognition, never used for
    attendance.
  - The video server asks the API before every connection. Tokens are signed for
    one action, one camera, and one viewing, and expire quickly.
  - Viewings are written before video starts; the database refuses to delete or
    rewrite them. Employees read them for their own branch.
  - Camera addresses are encrypted with AES-256-GCM and must be private IP
    addresses.
  - Real use needs a legal review (Algerian law 18-07) and notices on site.

## Pending

- Distributed rate limiting across multiple API instances (the in-memory
  limiter is per process).
- Requiring the second factor for administrators (it is optional today).
- Refresh-token rotation (logout revocation is implemented via
  `tokenVersion`).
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
