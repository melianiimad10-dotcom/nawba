-- CreateTable
CREATE TABLE "payroll_slips" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "month" CHAR(7) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "snapshot" JSONB NOT NULL,
    "preparedBy" UUID NOT NULL,
    "approvedBy" UUID,
    "approvedAt" TIMESTAMP(3),
    "paidBy" UUID,
    "paidAt" TIMESTAMP(3),
    "reference" VARCHAR(120),

    CONSTRAINT "payroll_slips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payroll_slips_organizationId_month_idx" ON "payroll_slips"("organizationId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_slips_employeeId_month_key" ON "payroll_slips"("employeeId", "month");

-- AddForeignKey
ALTER TABLE "payroll_slips" ADD CONSTRAINT "payroll_slips_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
