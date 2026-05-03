-- Run this in your Supabase SQL Editor to migrate the users table to support multiple organizations

ALTER TABLE public.users ALTER COLUMN organization_id TYPE uuid[] USING ARRAY[organization_id];

-- Insert or update the required user
INSERT INTO public.users (
  id, email, name, role, avatar_url, organization_id, created_at, updated_at, cal_key, cal_username
) VALUES (
  'aa2ba6c7-ece8-4a1d-974e-3461c7705b2e', 
  'sdeinternauravms@gmail.com', 
  'AuraVMS SDE Intern', 
  'Super Admin', 
  'https://lh3.googleusercontent.com/a/ACg8ocI9HEaqBVZHxUA1yT8ctW70NqFMH6lheY6A9bBzxzHccUeWZA=s96-c', 
  '{6fa07080-3c58-4c36-a36b-2cea9d92dd1e}', 
  '2026-02-20 09:57:26.731476+00', 
  '2026-02-20 09:57:26.731476+00', 
  'cal_live_5f10d2476c7a077fc33554748e7aca9b', 
  'auravms-sde-intern-dojizt'
) ON CONFLICT (id) DO UPDATE SET 
  organization_id = '{6fa07080-3c58-4c36-a36b-2cea9d92dd1e}';


-- Team Invitations Table
CREATE TABLE public.team_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    token VARCHAR(255) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'accepted', 'expired'
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);


-- ADDED BY AI: OPENAI VECTOR MIGRATION
-- ----------------------------------------------------------------------------
-- MIGRATION: OpenAI 1536-Dimension Vector Search and Hybrid RPCs
-- ----------------------------------------------------------------------------

-- Enable the pgvector extension if not already present
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Standardize Vector Columns to OpenAI's 1536 dimensions
ALTER TABLE public.jobs DROP COLUMN IF EXISTS embedding;
ALTER TABLE public.jobs ADD COLUMN embedding vector(1536);

ALTER TABLE public.job_applications DROP COLUMN IF EXISTS embedding;
ALTER TABLE public.job_applications ADD COLUMN embedding vector(1536);

-- 2. Clean up old function signatures
DROP FUNCTION IF EXISTS match_candidates;
DROP FUNCTION IF EXISTS match_jobs;

-- 3. Create new hybrid search RPC for Candidates (Joined with job_applications)
CREATE OR REPLACE FUNCTION match_candidates (
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  filter_org_id uuid DEFAULT NULL,
  filter_job_id uuid DEFAULT NULL
)
RETURNS TABLE (
  job_application_id uuid,
  candidate_id uuid,
  job_id uuid,
  first_name text,
  last_name text,
  email text,
  linkedin_url text,
  status text,
  ai_score text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY (
    SELECT
      ja.id as job_application_id,
      c.id as candidate_id,
      ja.job_id,
      c.first_name,
      c.last_name,
      c.email::text, -- Cast to text to match RETURNS TABLE signature
      c.linkedin_url,
      ja.status,
      ja.ai_score,
      1 - (ja.embedding <=> query_embedding) as similarity
    FROM public.job_applications ja
    JOIN public.candidates c ON c.id = ja.candidate_id
    WHERE 1 - (ja.embedding <=> query_embedding) > match_threshold
    AND (filter_org_id IS NULL OR ja.organization_id = filter_org_id)
    AND (filter_job_id IS NULL OR ja.job_id = filter_job_id)
    ORDER BY ja.embedding <=> query_embedding
    LIMIT match_count
  );
END;
$$;


-- 4. Create new hybrid search RPC for Jobs
CREATE OR REPLACE FUNCTION match_jobs (
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  filter_org_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  title text,
  description text,
  location text,
  status text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY (
    SELECT
      j.id,
      j.title,
      j.description,
      j.location,
      j.status,
      1 - (j.embedding <=> query_embedding) as similarity
    FROM public.jobs j
    WHERE 1 - (j.embedding <=> query_embedding) > match_threshold
    AND j.status = 'Published'
    AND (filter_org_id IS NULL OR j.organization_id = filter_org_id)
    ORDER BY j.embedding <=> query_embedding
    LIMIT match_count
  );
END;
$$;
