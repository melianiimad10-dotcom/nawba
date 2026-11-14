-- Session revocation: every logout increments this counter so previously
-- issued JWTs stop working before their expiry.
ALTER TABLE "users"
  ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;

-- Tenant-bound role assignments. The organization is copied from the user
-- so a role row from another tenant cannot be used to grant access.
ALTER TABLE "user_roles"
  ADD COLUMN "organizationId" UUID;

UPDATE "user_roles" AS user_role
SET "organizationId" = app_user."organizationId"
FROM "users" AS app_user
WHERE app_user."id" = user_role."userId";

ALTER TABLE "user_roles"
  ALTER COLUMN "organizationId" SET NOT NULL;

CREATE INDEX "user_roles_organizationId_idx"
  ON "user_roles"("organizationId");

ALTER TABLE "user_roles"
  ADD CONSTRAINT "user_roles_organizationId_fkey"
  FOREIGN KEY ("organizationId")
  REFERENCES "organizations"("id")
  ON DELETE RESTRICT
  ON UPDATE CASCADE;
