-- Tamper-evident attendance ledger.
-- Every attendance event appends one entry whose hash covers the previous
-- entry, so a later edit made directly in the database becomes detectable.
-- The chain is written by the database itself: no code path can record an
-- event and forget the ledger. Format: docs/ATTENDANCE_LEDGER.md.

CREATE TABLE "attendance_ledger" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "seq" INTEGER NOT NULL,
  -- No foreign key on purpose: the entry must outlive a deleted event.
  "event_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "payload" TEXT NOT NULL,
  "prev_hash" CHAR(64) NOT NULL,
  "hash" CHAR(64) NOT NULL,
  -- True for events that already existed when the ledger was installed.
  "backfilled" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_ledger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_ledger_organization_id_fkey" FOREIGN KEY ("organization_id")
    REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "attendance_ledger_organization_id_seq_key"
  ON "attendance_ledger"("organization_id", "seq");
CREATE UNIQUE INDEX "attendance_ledger_event_id_key" ON "attendance_ledger"("event_id");
CREATE INDEX "attendance_ledger_employee_id_seq_idx" ON "attendance_ledger"("employee_id", "seq");

CREATE OR REPLACE FUNCTION ledger_digest(value TEXT) RETURNS TEXT AS $$
  SELECT encode(sha256(convert_to(value, 'UTF8')), 'hex');
$$ LANGUAGE sql IMMUTABLE STRICT;

CREATE OR REPLACE FUNCTION append_attendance_ledger(event attendance_events, is_backfill BOOLEAN)
RETURNS void AS $$
DECLARE
  last_seq INTEGER;
  last_hash TEXT;
  entry_payload TEXT;
BEGIN
  -- One writer at a time per organization keeps the sequence gapless.
  PERFORM pg_advisory_xact_lock(hashtextextended('attendance_ledger:' || event."organizationId"::text, 0));

  SELECT seq, hash INTO last_seq, last_hash
  FROM attendance_ledger
  WHERE organization_id = event."organizationId"
  ORDER BY seq DESC LIMIT 1;

  last_seq := COALESCE(last_seq, 0) + 1;
  last_hash := COALESCE(last_hash, repeat('0', 64));

  -- Free text is hashed: it can neither forge a line nor leak into receipts.
  entry_payload := array_to_string(ARRAY[
    'nawba-ledger-v1',
    event."organizationId"::text,
    last_seq::text,
    event.id::text,
    event."employeeId"::text,
    event."branchId"::text,
    event.type::text,
    event.source::text,
    to_char(event.occurred_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    to_char(event.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    COALESCE(event.created_by_user_id::text, '-'),
    COALESCE(ledger_digest(event.device_id), '-'),
    COALESCE(ledger_digest(event.reason), '-')
  ], E'\n');

  INSERT INTO attendance_ledger
    (organization_id, seq, event_id, employee_id, payload, prev_hash, hash, backfilled)
  VALUES
    (event."organizationId", last_seq, event.id, event."employeeId", entry_payload,
     last_hash, ledger_digest(last_hash || E'\n' || entry_payload), is_backfill);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION attendance_ledger_on_event() RETURNS trigger AS $$
BEGIN
  PERFORM append_attendance_ledger(NEW, false);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- The entry attests the state found at installation time, not earlier history.
DO $$
DECLARE
  existing attendance_events;
BEGIN
  FOR existing IN
    SELECT id, "organizationId", "branchId", "employeeId", type, source,
           occurred_at, device_id, created_by_user_id, created_at, reason
    FROM attendance_events
    ORDER BY "organizationId", created_at, id
  LOOP
    PERFORM append_attendance_ledger(existing, true);
  END LOOP;
END;
$$;

-- "zz_" makes it fire after the foreign-key checks, so the advisory lock is
-- never held while waiting for an employee row lock.
CREATE TRIGGER zz_attendance_ledger_append
AFTER INSERT ON "attendance_events"
FOR EACH ROW EXECUTE FUNCTION attendance_ledger_on_event();

CREATE OR REPLACE FUNCTION reject_attendance_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'attendance_ledger is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER attendance_ledger_immutable
BEFORE UPDATE OR DELETE ON "attendance_ledger"
FOR EACH ROW EXECUTE FUNCTION reject_attendance_ledger_mutation();

CREATE TRIGGER attendance_ledger_no_truncate
BEFORE TRUNCATE ON "attendance_ledger"
FOR EACH STATEMENT EXECUTE FUNCTION reject_attendance_ledger_mutation();
