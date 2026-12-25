#!/bin/sh
# Database operations shared by nawba.sh and nawba.ps1. Runs inside the
# PostgreSQL container, over its local socket, so no password is needed.
set -eu
export PGOPTIONS='--client-min-messages=warning'

LIVE="$POSTGRES_DB"
NEXT="${LIVE}_restore"
PREVIOUS="${LIVE}_previous"
BACKUP_FILE=/tmp/nawba-backup.dump
RESTORE_FILE=/tmp/nawba-restore.dump
# Tables whose rows must come back byte for byte.
PROTECTED="attendance_events attendance_ledger payroll_revisions audit_logs camera_accesses employee_file_views"

query() {
  psql -X -q -A -t -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"
}

has_table() {
  [ "$(query "$1" "SELECT to_regclass('public.$2') IS NOT NULL")" = t ]
}

count_organizations() {
  if has_table "$LIVE" organizations; then
    query "$LIVE" 'SELECT count(*) FROM organizations'
  else
    echo 0
  fi
}

# True only when the single organization is the one created by the demo seed.
is_demo() {
  has_table "$LIVE" organizations && [ "$(query "$LIVE" "
    SELECT count(*) = 1 AND bool_and(id = '00000000-0000-0000-0000-000000000001')
    FROM organizations")" = t ]
}

# Recomputes every hash of the attendance chain. Prints one summary line and
# fails if an entry was altered or removed, or if an event no longer says what
# its entry recorded. The payload format comes from migration 0011.
verify_ledger() {
  if ! has_table "$1" attendance_ledger; then
    echo 'ledger=absent'
    return 0
  fi
  result=$(query "$1" "
    WITH chain AS (
      SELECT organization_id, seq, event_id, prev_hash, hash,
        hash = encode(sha256(convert_to(prev_hash || E'\n' || payload, 'UTF8')), 'hex')
        AND prev_hash = COALESCE(lag(hash) OVER w, repeat('0', 64))
        AND seq = row_number() OVER w AS ok
      FROM attendance_ledger
      WINDOW w AS (PARTITION BY organization_id ORDER BY seq)
    ), altered AS (
      SELECT count(*) AS total
      FROM attendance_events e JOIN attendance_ledger l ON l.event_id = e.id
      WHERE l.\"organization_id\" <> e.\"organizationId\" OR l.employee_id <> e.\"employeeId\"
        OR l.payload <> array_to_string(ARRAY[
        'nawba-ledger-v1', e.\"organizationId\"::text, l.seq::text, e.id::text,
        e.\"employeeId\"::text, e.\"branchId\"::text, e.type::text, e.source::text,
        to_char(e.occurred_at, 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"'),
        to_char(e.created_at, 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"'),
        COALESCE(e.created_by_user_id::text, '-'),
        COALESCE(ledger_digest(e.device_id), '-'),
        COALESCE(ledger_digest(e.reason), '-')], E'\n')
    )
    SELECT format('events=%s ledger=%s altered=%s broken=%s unmatched=%s digest=%s',
      (SELECT count(*) FROM attendance_events),
      count(*),
      (SELECT total FROM altered),
      count(*) FILTER (WHERE NOT ok),
      (SELECT count(*) FROM attendance_events e
        FULL JOIN attendance_ledger l ON l.event_id = e.id
        WHERE e.id IS NULL OR l.id IS NULL),
      left(encode(sha256(convert_to(COALESCE(
        string_agg(hash, '' ORDER BY organization_id, seq), ''), 'UTF8')), 'hex'), 16))
    FROM chain")
  echo "$result"
  case "$result" in
    *' altered=0 broken=0 unmatched=0 '*) return 0 ;;
    *) return 1 ;;
  esac
}

# For someone who lost both the phone and the recovery codes. Written to the audit log.
mfa_off() {
  changed=$(psql -X -q -A -t -v ON_ERROR_STOP=1 -v email="$1" -U "$POSTGRES_USER" -d "$LIVE" <<'SQL'
WITH target AS (
  UPDATE users SET mfa_secret = NULL, mfa_enabled_at = NULL, mfa_last_step = 0,
    mfa_recovery_hashes = ARRAY[]::text[]
  WHERE email = lower(:'email') AND mfa_enabled_at IS NOT NULL
  RETURNING id, "organizationId"
), logged AS (
  INSERT INTO audit_logs (id, "organizationId", action, entity_type, entity_id, reason)
  SELECT gen_random_uuid(), "organizationId", 'account.mfa_removed_on_server', 'user', id,
    'nawba mfa-off' FROM target
)
SELECT count(*) FROM target;
SQL
)
  [ "$changed" = 1 ] || { echo 'No account with a second factor has this address.' >&2; return 1; }
}

make_backup() {
  rm -f "$BACKUP_FILE"
  pg_dump -U "$POSTGRES_USER" -d "$LIVE" --format=custom --file="$BACKUP_FILE"
  pg_restore --list "$BACKUP_FILE" >/dev/null
  sha256sum "$BACKUP_FILE" | cut -d' ' -f1
}

# Encrypted copies: a marker line, an HMAC-SHA256 line, then AES-256-CBC data.
# The HMAC is checked first, so an altered file is never decrypted.
seal_mark='NAWBA-BACKUP-1'

mac_of() {
  mac_key=$(printf 'nawba-backup-mac-v1%s' "$NAWBA_BACKUP_KEY" | sha256sum | cut -d' ' -f1)
  openssl dgst -sha256 -mac HMAC -macopt "hexkey:$mac_key" -r "$1" | cut -d' ' -f1
}

seal_file() {
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:NAWBA_BACKUP_KEY \
    -in "$1" -out "$2.body"
  { echo "$seal_mark"; mac_of "$2.body"; cat "$2.body"; } > "$2"
  rm -f "$2.body"
}

is_sealed() { [ "$(head -c 14 "$1")" = "$seal_mark" ]; }

open_file() {
  tail -n +3 "$1" > "$2.body"
  if [ "$(sed -n 2p "$1" | tr -d '\r')" != "$(mac_of "$2.body")" ]; then
    rm -f "$2.body"
    echo 'Backup altered, or NAWBA_BACKUP_KEY is not the key it was made with.' >&2
    return 1
  fi
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:NAWBA_BACKUP_KEY \
    -in "$2.body" -out "$2"
  rm -f "$2.body"
}

BACKUP_ROOT=/backups
STATUS_FILE=/status/backup.json

write_status() {
  last=$(ls -1 "$BACKUP_ROOT"/nawba-auto-*.dump.enc 2>/dev/null | tail -n 1 || true)
  bytes=0 at=null
  if [ -n "$last" ]; then
    bytes=$(stat -c %s "$last")
    at="\"$(date -u -r "$last" +%Y-%m-%dT%H:%M:%SZ)\""
  fi
  kept=$(ls -1 "$BACKUP_ROOT"/nawba-auto-*.dump.enc 2>/dev/null | wc -l)
  free=$(df -Pk "$BACKUP_ROOT" | awk 'NR == 2 { printf "%.0f", $4 * 1024 }')
  printf '{"ok":%s,"checkedAt":"%s","lastAt":%s,"bytes":%s,"kept":%s,"freeBytes":%s}\n' \
    "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$at" "$bytes" "$kept" "$free" > "$STATUS_FILE.new"
  chmod 644 "$STATUS_FILE.new"
  mv "$STATUS_FILE.new" "$STATUS_FILE"
}

# Dumps, encrypts, then reads the copy back before it counts as a backup.
auto_backup() {
  target="$BACKUP_ROOT/nawba-auto-$(date -u +%Y%m%d-%H%M%S).dump.enc"
  original=$(make_backup) || return 1
  seal_file "$BACKUP_FILE" "$target.part" || return 1
  rm -f "$BACKUP_FILE"
  open_file "$target.part" /tmp/nawba-reread.dump || return 1
  copy=$(sha256sum /tmp/nawba-reread.dump | cut -d' ' -f1)
  rm -f /tmp/nawba-reread.dump
  [ "$original" = "$copy" ] || return 1
  mv "$target.part" "$target"
  # Only files made here are rotated, and only after a verified one exists.
  ls -1 "$BACKUP_ROOT"/nawba-auto-*.dump.enc | head -n "-${NAWBA_BACKUP_KEEP:-14}" |
    while read -r old; do rm -f "$old"; done
}

schedule() {
  [ -n "${NAWBA_BACKUP_KEY:-}" ] || { echo 'NAWBA_BACKUP_KEY is missing.' >&2; exit 1; }
  umask 077
  while true; do
    rm -f "$BACKUP_ROOT"/nawba-auto-*.part "$BACKUP_ROOT"/nawba-auto-*.part.body
    recent=$(find "$BACKUP_ROOT" -maxdepth 1 -name 'nawba-auto-*.dump.enc' -mmin -1440 | head -n 1)
    if [ -n "$recent" ]; then
      write_status true
    elif (set -e; auto_backup); then
      echo "Backup verified: $(ls -1 "$BACKUP_ROOT"/nawba-auto-*.dump.enc | tail -n 1)"
      write_status true
    else
      echo 'Backup FAILED, next try in 10 minutes.' >&2
      rm -f "$BACKUP_FILE" /tmp/nawba-reread.dump /tmp/nawba-reread.dump.body
      write_status false
    fi
    sleep 600 &
    wait $!
  done
}

check_restore_file() {
  # A file named .enc must really be sealed: a plain dump put in its place would
  # otherwise run unchecked.
  if [ -f "$RESTORE_FILE.enc" ]; then
    is_sealed "$RESTORE_FILE.enc" || {
      echo 'This .enc file is not an encrypted Nawba backup.' >&2
      return 1
    }
    open_file "$RESTORE_FILE.enc" "$RESTORE_FILE" || return 1
    rm -f "$RESTORE_FILE.enc"
  fi
  pg_restore --list "$RESTORE_FILE" | grep -q 'TABLE DATA public organizations' || {
    echo 'This file is not a readable Nawba backup.' >&2
    return 1
  }
}

# Compares the rows stored in the backup with the rows now in the database.
compare_table() {
  data=/tmp/nawba-compare.sql
  pg_restore --data-only --table="$2" --file="$data" "$RESTORE_FILE"
  header=$(grep -m1 "^COPY public\.$2 " "$data" || true)
  if [ -z "$header" ]; then
    rm -f "$data"
    echo "$2: not in this backup"
    return 0
  fi
  expected=$(sed -n '/^COPY public\./,/^\\\.$/p' "$data" | sed '1d;$d' | LC_ALL=C sort | sha256sum)
  rm -f "$data"
  actual=$(query "$1" "${header% FROM stdin;} TO STDOUT" | LC_ALL=C sort | sha256sum)
  if [ "$expected" != "$actual" ]; then
    echo "$2: DIFFERENT from the backup" >&2
    return 1
  fi
  echo "$2: identical ($(query "$1" "SELECT count(*) FROM $2") rows)"
}

# Restores next to the live database and swaps only once everything matches.
# The replaced database stays as <name>_previous until the next restore.
restore() {
  check_restore_file
  query postgres "DROP DATABASE IF EXISTS $NEXT WITH (FORCE)"
  query postgres "CREATE DATABASE $NEXT OWNER $POSTGRES_USER"
  pg_restore -U "$POSTGRES_USER" -d "$NEXT" --no-owner --exit-on-error \
    --single-transaction "$RESTORE_FILE"
  for table in $PROTECTED; do
    compare_table "$NEXT" "$table"
  done
  verify_ledger "$NEXT" || {
    echo 'The attendance ledger in this backup is not consistent (--force restores it anyway).' >&2
    [ "${1:-}" = force ] || return 1
  }
  query postgres "DROP DATABASE IF EXISTS $PREVIOUS WITH (FORCE)"
  query postgres "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity
    WHERE datname IN ('$LIVE', '$NEXT')" >/dev/null
  psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres --single-transaction \
    -c "ALTER DATABASE $LIVE RENAME TO $PREVIOUS" \
    -c "ALTER DATABASE $NEXT RENAME TO $LIVE"
  rm -f "$RESTORE_FILE"
}

case "${1:-}" in
  count) count_organizations ;;
  is-demo) is_demo ;;
  verify) verify_ledger "$LIVE" ;;
  mfa-off) mfa_off "${2:?address}" ;;
  backup) make_backup ;;
  check) check_restore_file ;;
  restore) restore "${2:-}" ;;
  schedule) trap 'exit 0' TERM INT; schedule ;;
  clean) rm -f "$BACKUP_FILE" "$RESTORE_FILE" "$RESTORE_FILE.enc" ;;
  *)
    echo 'usage: nawba-db count|is-demo|verify|mfa-off|backup|check|restore|schedule|clean' >&2
    exit 2
    ;;
esac
