-- Migration to update candidates table with ai_rationale

ALTER TABLE candidates 
-- Stores the AI's explanation for the candidate's score (e.g., "Matched due to 5 years Python experience...")
ADD COLUMN IF NOT EXISTS ai_rationale text;
