-- Live cameras. Nothing is recorded: only who watched what, when and why.
CREATE TYPE "CameraZone" AS ENUM ('entrance', 'shop', 'checkout', 'warehouse', 'office', 'parking');
CREATE TYPE "CameraSource" AS ENUM ('rtsp', 'device');
CREATE TYPE "CameraPurpose" AS ENUM ('security', 'incident', 'opening_closing', 'maintenance');

-- Position of the branch on the control-room map.
ALTER TABLE "branches"
  ADD COLUMN "latitude" DOUBLE PRECISION,
  ADD COLUMN "longitude" DOUBLE PRECISION,
  ADD CONSTRAINT "branches_position_check" CHECK (
    ("latitude" IS NULL AND "longitude" IS NULL)
    OR ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)
  );

CREATE TABLE "cameras" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "zone" "CameraZone" NOT NULL,
  "source" "CameraSource" NOT NULL,
  -- AES-256-GCM, because the address usually holds the camera's password.
  "encrypted_url" TEXT,
  -- People must be informed before a camera can be turned on.
  "notice_posted" BOOLEAN NOT NULL DEFAULT false,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "archived_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cameras_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cameras_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "cameras_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "cameras_notice_check" CHECK (NOT "enabled" OR "notice_posted"),
  CONSTRAINT "cameras_url_check" CHECK (("source" = 'rtsp') = ("encrypted_url" IS NOT NULL))
);
CREATE INDEX "cameras_organization_id_branch_id_idx" ON "cameras"("organization_id", "branch_id");

CREATE TABLE "camera_accesses" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "camera_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "purpose" "CameraPurpose" NOT NULL,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMP(3),
  CONSTRAINT "camera_accesses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "camera_accesses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "camera_accesses_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "camera_accesses_camera_id_fkey" FOREIGN KEY ("camera_id") REFERENCES "cameras"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "camera_accesses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "camera_accesses_organization_id_started_at_idx" ON "camera_accesses"("organization_id", "started_at");
CREATE INDEX "camera_accesses_branch_id_started_at_idx" ON "camera_accesses"("branch_id", "started_at");
CREATE INDEX "camera_accesses_camera_id_started_at_idx" ON "camera_accesses"("camera_id", "started_at");

-- A viewing can only be prolonged, then closed. It can never be hidden.
CREATE OR REPLACE FUNCTION protect_camera_access() RETURNS trigger AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'camera_accesses cannot be deleted';
  END IF;
  IF OLD.ended_at IS NOT NULL
    OR NEW.last_seen_at < OLD.last_seen_at
    OR (NEW.id, NEW.organization_id, NEW.branch_id, NEW.camera_id, NEW.user_id, NEW.purpose, NEW.started_at)
      IS DISTINCT FROM
       (OLD.id, OLD.organization_id, OLD.branch_id, OLD.camera_id, OLD.user_id, OLD.purpose, OLD.started_at)
  THEN
    RAISE EXCEPTION 'camera_accesses can only be prolonged or closed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER camera_accesses_protected
BEFORE UPDATE OR DELETE ON "camera_accesses"
FOR EACH ROW EXECUTE FUNCTION protect_camera_access();
CREATE TRIGGER camera_accesses_no_truncate
BEFORE TRUNCATE ON "camera_accesses"
FOR EACH STATEMENT EXECUTE FUNCTION protect_camera_access();
