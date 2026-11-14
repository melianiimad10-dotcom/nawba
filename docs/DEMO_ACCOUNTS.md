# Demo Accounts

These accounts exist only in the local demo environment. The seed refuses
to run in production and requires `ALLOW_DEMO_SEED=true`.

## Employee demo account

| Field | Value |
|---|---|
| Email | `employee.demo@example.test` |
| Password | `EmployeeDemo2026!` |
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
cd "C:\Users\imed\Desktop\workforce-os-starter (27)\workforce-os"
$env:ALLOW_DEMO_SEED = "true"
$env:NODE_ENV = "development"
$env:DATABASE_URL = "postgresql://workforce:workforce@localhost:55432/workforce?schema=public"
npx prisma db seed
```

The seed is deliberately blocked in production.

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
