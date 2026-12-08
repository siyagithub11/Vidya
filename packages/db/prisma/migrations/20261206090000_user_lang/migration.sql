-- Screen language per staff login ("en" or "hi"). Existing users keep English.
ALTER TABLE "users" ADD COLUMN "lang" TEXT NOT NULL DEFAULT 'en';
