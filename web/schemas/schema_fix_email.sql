-- Relax email constraint on candidates table
-- Sourced candidates often do not have emails initially

ALTER TABLE candidates
ALTER COLUMN email DROP NOT NULL;
