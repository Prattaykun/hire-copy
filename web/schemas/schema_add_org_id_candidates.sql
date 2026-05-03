-- Add organization_id column to candidates table
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS organization_id UUID;

-- Backfill existing data with the provided Organization ID
UPDATE candidates 
SET organization_id = '6fa07080-3c58-4c36-a36b-2cea9d92dd1e' 
WHERE organization_id IS NULL;

-- Make organization_id NOT NULL after backfill (optional, but good practice if all candidates must belong to an org)
-- ALTER TABLE candidates ALTER COLUMN organization_id SET NOT NULL;
