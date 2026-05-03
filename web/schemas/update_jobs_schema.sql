-- Add missing columns to jobs table
ALTER TABLE public.jobs 
ADD COLUMN IF NOT EXISTS department_id uuid,
ADD COLUMN IF NOT EXISTS seniority_level text,
ADD COLUMN IF NOT EXISTS skills text[],
ADD COLUMN IF NOT EXISTS salary_min integer,
ADD COLUMN IF NOT EXISTS salary_max integer,
ADD COLUMN IF NOT EXISTS location text,
ADD COLUMN IF NOT EXISTS work_arrangement text,
ADD COLUMN IF NOT EXISTS opening_count integer DEFAULT 1;

-- Ensure hiring_manager_id is correct type (it was text in generated schema, usually should be uuid)
-- If it exists as text, we might want to cast it or leave it. 
-- For now, let's keep it simple and just Ensure it exists.
-- (It was in generated schema as text)

-- Add RLS Policy for Inserting Jobs
-- Allow authenticated users to insert jobs
CREATE POLICY "Enable insert for authenticated users only" ON "public"."jobs"
AS PERMISSIVE FOR INSERT
TO authenticated
WITH CHECK (true);

-- Allow authenticated users to update their own jobs (created_by)
CREATE POLICY "Enable update for users based on created_by" ON "public"."jobs"
AS PERMISSIVE FOR UPDATE
TO authenticated
USING (auth.uid() = created_by)
WITH CHECK (auth.uid() = created_by);
