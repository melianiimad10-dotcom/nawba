# Demo Accounts

These accounts exist only in the local demo environment. The seed refuses
to run in production and requires `ALLOW_DEMO_SEED=true`.

## Employee demo account

| Field | Value |
|---|---|
| Email | `employee.demo@example.test` |
| Password | `SEED_EMPLOYEE_PASSWORD` (from `.env`) |
| Role | `employee` only |
| Organization | Solution Maxi |
| Branch | Algiers (فرع الجزائر العاصمة) |
| Employee number | `SM-007` |
| Job title | Demo Employee |

The account is recreated idempotently by `apps/api/prisma/seed.ts`. If it
already exists, the seed resets its password hash, employee link, branch,
active status, login lockout, and token version, and removes every role
except `employee`.

## What to test as the employee

- Log in at `/login`.
- Open `/me` and view the profile.
- Edit permitted profile fields (phone, address, emergency contact).
- Check in, start/end a break, record a temporary exit/return, and check
  out.
- View today's status, attendance history, and attendance statistics.
- Submit an attendance correction request.
- Request leave and view leave balances/history.
- Request overtime and view overtime history.
- View notifications and unread counts.
- Open `/scan` from the link on the branch QR code or paste a signed
  token, and verify a QR check-in/check-out.
- Managers can refresh or disable branch codes and review scan history at
  `/qr`.

## What the employee must not access

- `/users` and `/api/users`
- `/employees` directory and `/api/employees`
- `/reports` organization-wide data
- Another employee's profile or attendance
- Manager approval endpoints

## Demo admin account

Use the values in `.env`:

- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`

The seed prints only the admin email, never the password.

## Resetting the demo account

```powershell
# Run from the extracted Nawba project root.
$env:ALLOW_DEMO_SEED = "true"
$env:NODE_ENV = "development"
# DATABASE_URL and SEED_EMPLOYEE_PASSWORD come from your local .env
npx prisma db seed
```

The seed is deliberately blocked in production.

## Deployed environments

Because the seed cannot run in production, these demo accounts do not
exist in a deployed database. To create or reset a single administrator
there without adding demo branches, employees, or attendance data:

```bash
CONFIRM=YES \
DATABASE_URL="<database-url-with-credentials>" \
ADMIN_EMAIL="admin@example.com" \
ADMIN_PASSWORD="<12-128 characters>" \
ADMIN_FULL_NAME="Super Administrator" \
node scripts/create-admin-account.mjs
```

- `ADMIN_ORGANIZATION_NAME` — required only when several organizations
  exist; the script lists the valid names when it is missing.
- `RESET_PASSWORD=YES` — also replace the password of an existing
  account, clear its lockout, and revoke its sessions.
- `DRY_RUN=YES` — print the plan and write nothing.
- The script never prints the password or `DATABASE_URL`.

Accounts live in PostgreSQL, not in Vercel. Registering credentials in
Vercel creates nothing; either create the account in the database the
deployed API uses, or point `API_URL` at an API backed by a database
that already holds it.

Verified locally: create returned `created super_admin`,
`POST /api/auth/login` returned `201`, a wrong password returned `401`,
and the temporary account was deleted afterwards.

## Demo data scale

The seed creates 2 branches, 3 departments, and 7 employees (including
`SM-007`), 2 shifts, assignments, and idempotent attendance history.
Rerunning the seed does not duplicate attendance events.

## QR attendance

Branch QR tokens are signed with `QR_TOKEN_SECRET` when set, otherwise
`JWT_SECRET`. Both must be at least 32 characters. QR tokens are
short-lived (60–3600 seconds) and only token metadata is stored.

Scans outside the assigned shift window, including the 120-minute early
and 240-minute late attendance margins, are rejected as `off_shift`; no
attendance event is created and the dashboard status does not change.
