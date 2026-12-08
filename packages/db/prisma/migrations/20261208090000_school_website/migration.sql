-- Public website: content JSON on the school, photos in their own table.
ALTER TABLE "schools" ADD COLUMN IF NOT EXISTS "website" JSONB;

CREATE TABLE IF NOT EXISTS "site_images" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "site_images_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "site_images_school_id_idx" ON "site_images"("school_id");
DO $$ BEGIN
  ALTER TABLE "site_images" ADD CONSTRAINT "site_images_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
