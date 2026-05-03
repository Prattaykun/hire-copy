-- Enable RLS (confirming)
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

-- DROP existing policies to ensure clean state
DROP POLICY IF EXISTS "Enable read access for all users" ON public.jobs;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.jobs;
DROP POLICY IF EXISTS "Enable update for users based on created_by" ON public.jobs;
DROP POLICY IF EXISTS "Enable insert for users based on created_by" ON public.jobs;
DROP POLICY IF EXISTS "Enable insert for authenticated users" ON public.jobs;
DROP POLICY IF EXISTS "Enable update for creators" ON public.jobs;

-- 1. READ: Everyone can see jobs (or restrict to auth if preferred)
CREATE POLICY "Enable read access for all users" ON public.jobs
FOR SELECT USING (true);

-- 2. INSERT: Authenticated users can create jobs
CREATE POLICY "Enable insert for authenticated users" ON public.jobs
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = created_by);

-- 3. UPDATE: Creators can update their jobs
CREATE POLICY "Enable update for creators" ON public.jobs
FOR UPDATE TO authenticated
USING (auth.uid() = created_by)
WITH CHECK (auth.uid() = created_by);
