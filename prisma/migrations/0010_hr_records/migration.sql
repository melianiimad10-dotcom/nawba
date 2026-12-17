CREATE TABLE "hr_records" (
 "id" UUID PRIMARY KEY,
 "organizationId" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
 "employeeId" UUID REFERENCES "employees"("id") ON DELETE RESTRICT,
 "kind" TEXT NOT NULL, "title" TEXT NOT NULL, "detail" TEXT NOT NULL,
 "stage" TEXT NOT NULL, "start" DATE NOT NULL, "due" DATE,
 "notes" TEXT NOT NULL, "steps" JSONB NOT NULL,
 "revision" INTEGER NOT NULL DEFAULT 1, "archived" BOOLEAN NOT NULL DEFAULT false,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "hr_records_organizationId_employeeId_idx" ON "hr_records"("organizationId","employeeId");
