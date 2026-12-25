-- Phones that keep a copy of the register's signed state. This table only
-- counts them: the proof lives on each phone, out of the server's reach.
CREATE TABLE "ledger_witnesses" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "tree_size" INTEGER NOT NULL,
  "root_hash" CHAR(64) NOT NULL,
  -- True when the phone reports a state the register no longer extends.
  "conflict" BOOLEAN NOT NULL DEFAULT false,
  "seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ledger_witnesses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ledger_witnesses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_witnesses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ledger_witnesses_user_id_root_hash_key" ON "ledger_witnesses"("user_id", "root_hash");
CREATE INDEX "ledger_witnesses_organization_id_seen_at_idx" ON "ledger_witnesses"("organization_id", "seen_at");

-- Which browser sent a punch: a random mark, hashed with a server key. It says
-- "the same phone", never which phone, and is not part of the sealed register.
CREATE TABLE "punch_devices" (
  "event_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "device_mark" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "punch_devices_pkey" PRIMARY KEY ("event_id"),
  CONSTRAINT "punch_devices_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "attendance_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "punch_devices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "punch_devices_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "punch_devices_organization_id_device_mark_created_at_idx" ON "punch_devices"("organization_id", "device_mark", "created_at");

-- What a person concluded about an alert. Alerts themselves are computed.
CREATE TYPE "AlertVerdict" AS ENUM ('explained', 'confirmed');
CREATE TABLE "alert_reviews" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  -- Digest of the rule and the events it points at.
  "alert_key" CHAR(64) NOT NULL,
  "verdict" "AlertVerdict" NOT NULL,
  "note" VARCHAR(300) NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "alert_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alert_reviews_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alert_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "alert_reviews_organization_id_alert_key_key" ON "alert_reviews"("organization_id", "alert_key");
