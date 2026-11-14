-- Admin-managed branch QR attendance verification.
-- QR tokens are signed server-side; only token metadata is stored here.
-- HISTORICAL SCAN RECORDS NEVER CONTAIN THE RAW SIGNED TOKEN.

CREATE TYPE "QrCodeStatus" AS ENUM ('active', 'disabled');
CREATE TYPE "QrScanAction" AS ENUM ('check_in', 'check_out');
CREATE TYPE "QrScanResult" AS ENUM (
  'success',
  'expired',
  'replayed',
  'disabled',
  'wrong_branch',
  'invalid_token',
  'duplicate',
  'invalid_sequence',
  'employee_inactive'
);

CREATE TABLE "attendance_qr_codes" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "status" "QrCodeStatus" NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "attendance_qr_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attendance_qr_codes_branchId_key"
  ON "attendance_qr_codes"("branchId");
CREATE INDEX "attendance_qr_codes_organizationId_status_idx"
  ON "attendance_qr_codes"("organizationId", "status");

ALTER TABLE "attendance_qr_codes"
  ADD CONSTRAINT "attendance_qr_codes_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_codes_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "attendance_qr_tokens" (
  "id" UUID NOT NULL,
  "qr_code_id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "used_by_employee_id" UUID,
  "superseded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_qr_tokens_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "attendance_qr_tokens_qr_code_id_expires_at_idx"
  ON "attendance_qr_tokens"("qr_code_id", "expires_at");
CREATE INDEX "attendance_qr_tokens_organizationId_branchId_created_at_idx"
  ON "attendance_qr_tokens"("organizationId", "branchId", "created_at");

ALTER TABLE "attendance_qr_tokens"
  ADD CONSTRAINT "attendance_qr_tokens_qr_code_id_fkey"
  FOREIGN KEY ("qr_code_id") REFERENCES "attendance_qr_codes"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_tokens_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_tokens_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_tokens_used_by_employee_id_fkey"
  FOREIGN KEY ("used_by_employee_id") REFERENCES "employees"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "attendance_qr_scans" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID,
  "employeeId" UUID NOT NULL,
  "qr_code_id" UUID,
  "token_id" UUID,
  "action" "QrScanAction",
  "result" "QrScanResult" NOT NULL,
  "reason" VARCHAR(300),
  "event_id" UUID,
  "client_request_id" VARCHAR(64),
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_qr_scans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attendance_qr_scans_employeeId_client_request_id_key"
  ON "attendance_qr_scans"("employeeId", "client_request_id");
CREATE INDEX "attendance_qr_scans_organizationId_occurred_at_idx"
  ON "attendance_qr_scans"("organizationId", "occurred_at");
CREATE INDEX "attendance_qr_scans_branchId_occurred_at_idx"
  ON "attendance_qr_scans"("branchId", "occurred_at");
CREATE INDEX "attendance_qr_scans_employeeId_occurred_at_idx"
  ON "attendance_qr_scans"("employeeId", "occurred_at");
CREATE INDEX "attendance_qr_scans_result_occurred_at_idx"
  ON "attendance_qr_scans"("result", "occurred_at");

ALTER TABLE "attendance_qr_scans"
  ADD CONSTRAINT "attendance_qr_scans_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_scans_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_scans_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "employees"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_scans_qr_code_id_fkey"
  FOREIGN KEY ("qr_code_id") REFERENCES "attendance_qr_codes"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_qr_scans_token_id_fkey"
  FOREIGN KEY ("token_id") REFERENCES "attendance_qr_tokens"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
