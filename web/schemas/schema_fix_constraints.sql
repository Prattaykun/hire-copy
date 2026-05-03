-- Relax constraints on candidates table
-- Allow NULL for optional fields

ALTER TABLE candidates
ALTER COLUMN resume_url DROP NOT NULL;

-- These seem to be strict too based on errors
ALTER TABLE candidates
ALTER COLUMN linkedin_url DROP NOT NULL;

-- Ensure AI columns are nullable (should be from previous migration but safe to repeat)
ALTER TABLE candidates ALTER COLUMN ai_score DROP NOT NULL;
ALTER TABLE candidates ALTER COLUMN ai_rationale DROP NOT NULL;
