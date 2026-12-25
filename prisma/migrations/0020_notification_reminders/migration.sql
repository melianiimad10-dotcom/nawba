-- A reminder found again by a later pass, or by another API instance, is written
-- once per person. Ordinary notifications have no key and are not concerned.
ALTER TABLE "notifications" ADD COLUMN "dedupe_key" VARCHAR(160);
CREATE UNIQUE INDEX "notifications_userId_dedupe_key_key" ON "notifications"("userId", "dedupe_key");
