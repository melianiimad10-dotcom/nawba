-- The same attendance serves a company, a school, a restaurant or a factory:
-- only the words, the pages shown and the way to call the roll change.
CREATE TYPE "OrganizationKind" AS ENUM ('company', 'school', 'restaurant', 'factory');
ALTER TABLE "organizations" ADD COLUMN "kind" "OrganizationKind" NOT NULL DEFAULT 'company';

-- Why somebody expected was not there, written by whoever called the roll.
CREATE TYPE "AbsenceReason" AS ENUM ('unknown', 'sick', 'family', 'transport', 'authorized', 'other');
CREATE TABLE "absence_notes" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "reason" "AbsenceReason" NOT NULL,
  "justified" BOOLEAN NOT NULL DEFAULT false,
  "note" VARCHAR(200),
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "absence_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "absence_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "absence_notes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "absence_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "absence_notes_employee_id_date_key" ON "absence_notes"("employee_id", "date");
CREATE INDEX "absence_notes_organization_id_date_idx" ON "absence_notes"("organization_id", "date");
