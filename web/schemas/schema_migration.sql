-- Add AI columns to candidates table

ALTER TABLE candidates
ADD COLUMN IF NOT EXISTS ai_score FLOAT,
ADD COLUMN IF NOT EXISTS ai_rationale TEXT,
ADD COLUMN IF NOT EXISTS embedding vector(3072);
