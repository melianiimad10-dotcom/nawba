-- Two people of one branch exchange their shifts for a few days. The colleague
-- accepts first, then a manager decides. Approval writes ordinary assignments.
CREATE TYPE "ShiftSwapStatus" AS ENUM (
  'waiting_colleague', 'waiting_manager', 'approved', 'declined', 'rejected', 'cancelled'
);

CREATE TABLE "shift_swaps" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "requester_id" UUID NOT NULL,
  "colleague_id" UUID NOT NULL,
  "from_date" DATE NOT NULL,
  "to_date" DATE NOT NULL,
  "reason" VARCHAR(300) NOT NULL,
  "status" "ShiftSwapStatus" NOT NULL DEFAULT 'waiting_colleague',
  "answered_at" TIMESTAMP(3),
  "decided_by_user_id" UUID,
  "decision_note" VARCHAR(300),
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "shift_swaps_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shift_swaps_people_check" CHECK ("requester_id" <> "colleague_id"),
  CONSTRAINT "shift_swaps_dates_check" CHECK ("to_date" >= "from_date" AND "to_date" - "from_date" <= 6),
  CONSTRAINT "shift_swaps_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "shift_swaps_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "shift_swaps_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "shift_swaps_colleague_id_fkey" FOREIGN KEY ("colleague_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "shift_swaps_decided_by_user_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "shift_swaps_branch_id_status_idx" ON "shift_swaps"("branch_id", "status");
CREATE INDEX "shift_swaps_requester_id_idx" ON "shift_swaps"("requester_id");
CREATE INDEX "shift_swaps_colleague_id_idx" ON "shift_swaps"("colleague_id");
