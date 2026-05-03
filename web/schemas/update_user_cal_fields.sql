-- Migration to add Cal.com fields to the users table
-- And ensure the role constraint allows the new hierarchical roles

-- 1. Add new columns
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS cal_key TEXT,
ADD COLUMN IF NOT EXISTS cal_username TEXT;

-- 2. Update Role constraint if it exists (assuming it might be a check constraint)
-- We need to drop the old one and add a new one if we are enforcing it at the DB level.
-- If no DB-level check constraint exists and it's handled by Pydantic, we just need the Pydantic update.
-- Let's check if there's a check constraint on 'role'. In generated_schema.sql, role is TEXT with no check constraint.
-- Safe to just leave as TEXT in DB, validation will be handled by Pydantic.

-- (Optional) If we want a DB level check:
-- ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
-- ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('Super Admin', 'HR Head', 'HR Manager', 'Hiring Manager', 'Interviewer', 'Candidate'));

-- Note: In previous auth.py fix, we allowed 'Org Admin', which seems equivalent to 'Super Admin'.
-- User specifies: "Super Admin, HR Head, HR Manager, Hiring Manager, Interviewer, candidate".
-- We will update Pydantic models to match this exactly.
