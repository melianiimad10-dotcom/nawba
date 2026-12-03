# Audit remediation — 3 December 2026

The starting external report is audit 58 on gdp.dgco.site: overall 49/100,
security 18, architecture 57, optimization 89. This is a static heuristic
report, not evidence that production workflows or backups have been tested.

## Corrections

- Require explicit database URLs and demo credentials. No shared demo password
  or credential-bearing connection URL is shipped as a working default.
- Generate ephemeral unit-test passwords; retain success/failure assertions.
- Keep demo seeding disabled by default and validate the dedicated employee
  password before database writes. Bind the demo database only to loopback.
- Disable the Express identifying header. Next.js already disables its header
  on main; the separately deployed wasmer-web configuration needs the same fix.
- Split all three dictionaries into 20 domain modules each, preserving every
  translation value and the public Messages type.
- Extract presentation sections from the employee workspace, QR administration,
  reports, dashboard and employee management. Keep permission checks and data
  fetching in the existing server pages.
- Share HTTP error translations and accessible form feedback across forms.
- Share rate-limit verification logic and run independent page checks with
  bounded concurrency and timeouts.
- Add continuous type checks, unit tests, production builds and dependency
  auditing on pushes and pull requests.
- Package the full tracked source using Git, including the README, lockfile,
  documentation and tests that the previous archive omitted.

## Verification

TypeScript checks, 240 API tests and 45 web tests passed after the
refactor, including HTTP error mapping and deployment headers.
The full production build succeeded, including all 36 statically generated
routes. npm audit --omit=dev reported zero known vulnerabilities. A value-by-
value comparison verified that Arabic, French and English dictionaries are
unchanged.

## Remaining work and interpretation

Several large services and components still need incremental decomposition.
Production latency includes hosting cold starts and must be measured after
redeployment. Sequential HTTP attempts in the rate-limit test are intentional,
not a database N+1 query. CLI progress output is intentional, not an exposed
HTTP debug response. Unit-test fixtures are not production credentials.

The repository uses one npm workspace lockfile at its root. Per-workspace
lockfiles would conflict with this installation model; a scanner requiring
one beside every package.json produces a false positive.

No production database migration, backup restoration, real-device camera
check or employee-data change was performed by this remediation. No 100/100
score or complete production acceptance is claimed without a fresh report.
