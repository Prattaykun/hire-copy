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
  filter_org_id uuid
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
    AND ja.organization_id = filter_org_id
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
  filter_org_id uuid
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
    AND j.organization_id = filter_org_id
    ORDER BY j.embedding <=> query_embedding
    LIMIT match_count
  );
END;
$$;
