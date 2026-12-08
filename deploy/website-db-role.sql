-- A limited database login for the public website (apps/site), e.g. on Vercel.
-- It can read only what the website shows and add website enquiries.
-- It can NOT read fees paid, phone numbers of parents, marks, attendance or passwords.
--
-- Run once in the Neon SQL editor (as the owner role). Replace CHANGE-ME with a long random
-- password first (Neon: Roles → or keep this SQL). Run it again after new database updates
-- (pnpm db:deploy) if the website stops working; it is safe to run twice.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vidya_site') THEN
    CREATE ROLE vidya_site LOGIN PASSWORD 'CHANGE-ME';
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO vidya_site;

-- What the pages show
GRANT SELECT ON schools, academic_sessions, class_sections, fee_heads, fee_rules, site_images TO vidya_site;

-- Enquiry form: find the owner (only id and role), avoid duplicates, add the enquiry and its audit row
GRANT SELECT (id, school_id, role, created_at) ON users TO vidya_site;
GRANT SELECT (id, school_id, session_id, phone, grade, source, created_at, child_name) ON admissions TO vidya_site;
GRANT INSERT ON admissions TO vidya_site;
GRANT SELECT (id) ON audit_logs TO vidya_site;
GRANT INSERT ON audit_logs TO vidya_site;

-- Verify a TC: TC number, name, date, last class
GRANT SELECT (id, school_id, name, tc_no, tc_issued_on) ON students TO vidya_site;
GRANT SELECT (id, student_id, class_section_id, session_id) ON enrollments TO vidya_site;
