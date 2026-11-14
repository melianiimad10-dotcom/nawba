# Backup and Restore

## Objectives

- Define a backup schedule, retention, and restore procedure for
  PostgreSQL.
- Prove restores with a row-count parity check and a smoke login test.
- Keep backups encrypted, access-controlled, and outside the application
  host where possible.

## Local demo backup

```bash
docker exec workforce-demo-db pg_dump -U workforce -d workforce -Fc \
  > workforce-demo-$(date +%Y%m%d-%H%M%S).dump
```

## Production backup

Use the managed PostgreSQL provider's automated backups where available.
For self-managed PostgreSQL:

```bash
pg_dump "$DATABASE_URL" -Fc -f workforce-$(date +%Y%m%d-%H%M%S).dump
```

- Run at least daily.
- Retain according to the owner's data-retention decision.
- Encrypt at rest and in transit.
- Store in a separate failure domain from the database host.
- Record the backup result and size.

## Restore drill

1. Create an empty database.
2. Restore:

```bash
pg_restore --clean --if-exists -d "$RESTORE_DATABASE_URL" backup.dump
```

3. Run:

```bash
npx prisma migrate status
```

4. Compare row counts for `organizations`, `branches`, `employees`,
   `users`, `attendance_events`, `audit_logs`.
5. Start the API and run a login + attendance smoke test.
6. Record the drill date, duration, and any discrepancies.

## RPO/RTO

These must be confirmed with the owner:

- RPO: maximum acceptable data loss (for example 24 hours).
- RTO: maximum acceptable restore time (for example 4 hours).

## Important

- Never restore a production backup into a development environment with
  real employee data.
- Never commit backups or credentials to Git.
- Test the restore procedure before go-live.
