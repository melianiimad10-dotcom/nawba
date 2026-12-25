-- Second factor (TOTP) and one row per signed-in device.
ALTER TABLE "users"
  -- AES-256-GCM. Present without mfa_enabled_at while the setup is unfinished.
  ADD COLUMN "mfa_secret" TEXT,
  ADD COLUMN "mfa_enabled_at" TIMESTAMP(3),
  -- Last accepted time step: a code works only once.
  ADD COLUMN "mfa_last_step" INTEGER NOT NULL DEFAULT 0,
  -- SHA-256 of single-use random codes.
  ADD COLUMN "mfa_recovery_hashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "user_sessions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  -- Browser and system names only, never the network address.
  "device" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "user_sessions_user_id_expires_at_idx" ON "user_sessions"("user_id", "expires_at");
