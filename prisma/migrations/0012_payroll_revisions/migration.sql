-- Keep every version of a payslip. Saving a draft used to overwrite the
-- previous amounts without leaving a trace.
CREATE TABLE "payroll_revisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slip_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "actor_user_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_revisions_slip_id_fkey" FOREIGN KEY ("slip_id")
    REFERENCES "payroll_slips"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "payroll_revisions_slip_id_revision_key" ON "payroll_revisions"("slip_id", "revision");
CREATE INDEX "payroll_revisions_organization_id_idx" ON "payroll_revisions"("organization_id");

CREATE OR REPLACE FUNCTION payroll_revision_append() RETURNS trigger AS $$
BEGIN
  INSERT INTO payroll_revisions (slip_id, organization_id, revision, status, snapshot, actor_user_id)
  VALUES (NEW.id, NEW."organizationId", NEW.revision, NEW.status, NEW.snapshot,
    CASE NEW.status WHEN 'paid' THEN NEW."paidBy" WHEN 'approved' THEN NEW."approvedBy" ELSE NEW."preparedBy" END);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Amounts are final once approved; only the payment step may follow.
CREATE OR REPLACE FUNCTION protect_approved_payslip() RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'draft' AND (
    NEW.snapshot IS DISTINCT FROM OLD.snapshot
    OR NEW."employeeId" <> OLD."employeeId"
    OR NEW.month <> OLD.month
    OR NOT (OLD.status = 'approved' AND NEW.status = 'paid')
  ) THEN
    RAISE EXCEPTION 'an approved payslip can only be marked as paid';
  END IF;
  IF NEW.revision <= OLD.revision THEN
    RAISE EXCEPTION 'every payslip change needs a new revision';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Existing payslips start their history with the version known today.
INSERT INTO payroll_revisions (slip_id, organization_id, revision, status, snapshot, actor_user_id)
SELECT id, "organizationId", revision, status, snapshot,
  CASE status WHEN 'paid' THEN "paidBy" WHEN 'approved' THEN "approvedBy" ELSE "preparedBy" END
FROM payroll_slips;

CREATE TRIGGER payroll_slips_protect_approved
BEFORE UPDATE ON "payroll_slips"
FOR EACH ROW EXECUTE FUNCTION protect_approved_payslip();

CREATE TRIGGER payroll_slips_history
AFTER INSERT OR UPDATE ON "payroll_slips"
FOR EACH ROW EXECUTE FUNCTION payroll_revision_append();

CREATE OR REPLACE FUNCTION reject_payroll_revision_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'payroll_revisions is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payroll_revisions_immutable
BEFORE UPDATE OR DELETE ON "payroll_revisions"
FOR EACH ROW EXECUTE FUNCTION reject_payroll_revision_mutation();
