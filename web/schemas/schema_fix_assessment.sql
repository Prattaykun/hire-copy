-- Relax assessment_responses constraint on candidates table
-- Sourced candidates do not have assessment responses initially

ALTER TABLE candidates
ALTER COLUMN assessment_responses DROP NOT NULL;
