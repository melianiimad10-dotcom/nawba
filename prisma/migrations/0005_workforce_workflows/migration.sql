-- Workforce workflows: self-service attendance, corrections, leave,
-- overtime, notifications, audit enrichment, and database-enforced
-- immutability for attendance events and audit logs.

-- New attendance source for web check-in/check-out.
ALTER TYPE "AttendanceSource" ADD VALUE IF NOT EXISTS 'web';

-- Employee profile fields required by PRD 5.1.
ALTER TABLE "employees"
  ADD COLUMN "address" VARCHAR(255),
  ADD COLUMN "emergency_contact_name" VARCHAR(160),
  ADD COLUMN "emergency_contact_phone" VARCHAR(30);

-- Manual/corrected events must carry a justification.
ALTER TABLE "attendance_events"
  ADD COLUMN "reason" VARCHAR(500);

-- Audit enrichment.
ALTER TABLE "audit_logs"
  ADD COLUMN "branchId" UUID,
  ADD COLUMN "actor_role" VARCHAR(64),
  ADD COLUMN "reason" VARCHAR(500),
  ADD COLUMN "before" JSONB,
  ADD COLUMN "after" JSONB;

CREATE INDEX "audit_logs_organizationId_entityType_entityId_created_at_idx"
  ON "audit_logs"("organizationId", "entity_type", "entity_id", "created_at");

-- Request lifecycle enum.
CREATE TYPE "RequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

CREATE TABLE "attendance_adjustments" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "employeeId" UUID NOT NULL,
  "type" "AttendanceEventType" NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'pending',
  "requested_by_user_id" UUID NOT NULL,
  "decided_by_user_id" UUID,
  "decision_note" VARCHAR(500),
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "attendance_adjustments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "attendance_adjustments_organizationId_status_created_at_idx"
  ON "attendance_adjustments"("organizationId", "status", "created_at");
CREATE INDEX "attendance_adjustments_employeeId_created_at_idx"
  ON "attendance_adjustments"("employeeId", "created_at");

ALTER TABLE "attendance_adjustments"
  ADD CONSTRAINT "attendance_adjustments_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_adjustments_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_adjustments_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_adjustments_requested_by_user_id_fkey"
  FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "attendance_adjustments_decided_by_user_id_fkey"
  FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "leave_types" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "code" VARCHAR(32) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "paid" BOOLEAN NOT NULL DEFAULT true,
  "accrual_days" INTEGER NOT NULL DEFAULT 30,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "leave_types_organizationId_code_key"
  ON "leave_types"("organizationId", "code");

ALTER TABLE "leave_types"
  ADD CONSTRAINT "leave_types_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "leave_requests" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "employeeId" UUID NOT NULL,
  "leaveTypeId" UUID NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "days" INTEGER NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'pending',
  "requested_by_user_id" UUID NOT NULL,
  "decided_by_user_id" UUID,
  "decision_note" VARCHAR(500),
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "leave_requests_organizationId_status_created_at_idx"
  ON "leave_requests"("organizationId", "status", "created_at");
CREATE INDEX "leave_requests_employeeId_start_date_idx"
  ON "leave_requests"("employeeId", "start_date");

ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_requests_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_requests_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_requests_leaveTypeId_fkey"
  FOREIGN KEY ("leaveTypeId") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_requests_requested_by_user_id_fkey"
  FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_requests_decided_by_user_id_fkey"
  FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "leave_balances" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "employeeId" UUID NOT NULL,
  "leaveTypeId" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "entitled_days" INTEGER NOT NULL DEFAULT 30,
  "used_days" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "leave_balances_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "leave_balances_employeeId_leaveTypeId_year_key"
  ON "leave_balances"("employeeId", "leaveTypeId", "year");
CREATE INDEX "leave_balances_organizationId_year_idx"
  ON "leave_balances"("organizationId", "year");

ALTER TABLE "leave_balances"
  ADD CONSTRAINT "leave_balances_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_balances_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "leave_balances_leaveTypeId_fkey"
  FOREIGN KEY ("leaveTypeId") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "overtime_requests" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "employeeId" UUID NOT NULL,
  "date" DATE NOT NULL,
  "minutes" INTEGER NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'pending',
  "requested_by_user_id" UUID NOT NULL,
  "decided_by_user_id" UUID,
  "decision_note" VARCHAR(500),
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "overtime_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "overtime_requests_organizationId_status_date_idx"
  ON "overtime_requests"("organizationId", "status", "date");
CREATE INDEX "overtime_requests_employeeId_date_idx"
  ON "overtime_requests"("employeeId", "date");

ALTER TABLE "overtime_requests"
  ADD CONSTRAINT "overtime_requests_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "overtime_requests_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "overtime_requests_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "overtime_requests_requested_by_user_id_fkey"
  FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "overtime_requests_decided_by_user_id_fkey"
  FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "notifications" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "kind" VARCHAR(64) NOT NULL,
  "data" JSONB,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notifications_userId_read_at_created_at_idx"
  ON "notifications"("userId", "read_at", "created_at");
CREATE INDEX "notifications_organizationId_created_at_idx"
  ON "notifications"("organizationId", "created_at");

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "notifications_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Database-enforced immutability. Applied at the database layer so a bug
-- in the API, a rogue script, or a direct SQL session cannot rewrite
-- attendance history or the audit trail.
CREATE OR REPLACE FUNCTION reject_attendance_event_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'attendance_events are immutable; create a correction request instead';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER attendance_events_immutable
BEFORE UPDATE OR DELETE ON "attendance_events"
FOR EACH ROW EXECUTE FUNCTION reject_attendance_event_mutation();

CREATE OR REPLACE FUNCTION reject_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_immutable
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW EXECUTE FUNCTION reject_audit_log_mutation();
