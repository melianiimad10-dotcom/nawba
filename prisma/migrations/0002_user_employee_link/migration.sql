-- Link user accounts to employee records.
ALTER TABLE "users" ADD COLUMN "employeeId" UUID;

CREATE UNIQUE INDEX "users_employeeId_key" ON "users"("employeeId");

ALTER TABLE "users"
  ADD CONSTRAINT "users_employeeId_fkey"
  FOREIGN KEY ("employeeId")
  REFERENCES "employees"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;
