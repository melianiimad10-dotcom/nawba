-- Paid days off for a whole company. Religious dates follow the moon, so they
-- are entered by the company each year rather than computed.
CREATE TABLE "public_holidays" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "created_by_user_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "public_holidays_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "public_holidays_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "public_holidays_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "public_holidays_organization_id_date_key" ON "public_holidays"("organization_id", "date");
