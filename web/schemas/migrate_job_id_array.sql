-- ----------------------------------------------------------------------------
-- MIGRATION: Convert candidates.job_id to an array of UUIDs
-- PURPOSE: Allow a single candidate to apply for multiple jobs
-- ----------------------------------------------------------------------------

-- Step 1: Drop the NOT NULL constraint to allow candidates without a job assigned yet
ALTER TABLE public.candidates ALTER COLUMN job_id DROP NOT NULL;

-- Step 2: Convert existing singular UUID values into a single-element UUID array
ALTER TABLE public.candidates ALTER COLUMN job_id TYPE uuid[] USING (
  CASE 
    WHEN job_id IS NULL THEN '{}'::uuid[] 
    ELSE ARRAY[job_id]::uuid[] 
  END
);
