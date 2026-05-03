-- Consolidated Sourcing Fixes
-- Relax constraints for columns that are often empty for sourced candidates

-- 1. Assessment Responses (Not taken yet)
ALTER TABLE candidates ALTER COLUMN assessment_responses DROP NOT NULL;

-- 2. Embeddings (Generated later or in background)
ALTER TABLE candidates ALTER COLUMN embedding DROP NOT NULL;

-- 3. Email (Often missing in public profiles, populated by enrichment)
ALTER TABLE candidates ALTER COLUMN email DROP NOT NULL;

-- 4. Resume URL (Sourced from web, no file yet)
ALTER TABLE candidates ALTER COLUMN resume_url DROP NOT NULL;

-- 5. LinkedIn URL (Might be GitHub or other source)
ALTER TABLE candidates ALTER COLUMN linkedin_url DROP NOT NULL;
