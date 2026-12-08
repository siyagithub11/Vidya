-- Vidya: adds the staff "lang" column and the parent_accounts table if they are missing.
-- Safe to run more than once. Changes nothing that already exists.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lang" TEXT NOT NULL DEFAULT 'en';

CREATE TABLE IF NOT EXISTS "parent_accounts" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "must_change" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lang" TEXT NOT NULL DEFAULT 'hi',
    "last_login_at" TIMESTAMP(3),
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "parent_accounts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "parent_accounts_phone_idx" ON "parent_accounts"("phone");
CREATE UNIQUE INDEX IF NOT EXISTS "parent_accounts_school_id_phone_key" ON "parent_accounts"("school_id", "phone");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parent_accounts_school_id_fkey') THEN
    ALTER TABLE "parent_accounts" ADD CONSTRAINT "parent_accounts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parent_accounts_created_by_id_fkey') THEN
    ALTER TABLE "parent_accounts" ADD CONSTRAINT "parent_accounts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM _prisma_migrations WHERE migration_name = '20261206090000_user_lang' AND finished_at IS NOT NULL) THEN
    INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES (gen_random_uuid()::text, '886517a7d00be9d5f8aa4a573df17dacc35e9a66f5512043bc09b6ca570434ff', now(), '20261206090000_user_lang', now(), 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM _prisma_migrations WHERE migration_name = '20261207090000_parent_accounts' AND finished_at IS NOT NULL) THEN
    INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES (gen_random_uuid()::text, '427ce220365df94417cf11a77b573986ff5617d09b07d3a9fc53b74e4ce16ab8', now(), '20261207090000_parent_accounts', now(), 1);
  END IF;
END $$;

-- Check: both lines below should say true.
SELECT
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'lang') AS users_lang_ok,
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'parent_accounts') AS parent_accounts_ok;