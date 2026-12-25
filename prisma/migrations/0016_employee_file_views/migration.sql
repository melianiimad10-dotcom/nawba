-- Who opened an employee's file. The employee can read it; nobody can change it.
CREATE TYPE "EmployeeFileSection" AS ENUM ('profile', 'hr', 'payroll');

CREATE TABLE "employee_file_views" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  -- Role at that moment: it may change later.
  "viewer_role" VARCHAR(64) NOT NULL,
  "section" "EmployeeFileSection" NOT NULL,
  "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_file_views_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_file_views_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_file_views_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_file_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "employee_file_views_employee_id_opened_at_idx" ON "employee_file_views"("employee_id", "opened_at");
CREATE INDEX "employee_file_views_user_id_employee_id_section_opened_at_idx" ON "employee_file_views"("user_id", "employee_id", "section", "opened_at");

CREATE OR REPLACE FUNCTION protect_employee_file_views() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'employee_file_views is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER employee_file_views_protected
BEFORE UPDATE OR DELETE ON "employee_file_views"
FOR EACH ROW EXECUTE FUNCTION protect_employee_file_views();
CREATE TRIGGER employee_file_views_no_truncate
BEFORE TRUNCATE ON "employee_file_views"
FOR EACH STATEMENT EXECUTE FUNCTION protect_employee_file_views();
