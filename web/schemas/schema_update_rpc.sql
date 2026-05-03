-- ----------------------------------------------------------------------------
-- MIGRATION: Update Vector Search RPC for Job Applications Junction
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.match_candidates;

CREATE OR REPLACE FUNCTION public.match_candidates(
  query_embedding vector(3072),
  match_threshold float,
  match_count int,
  filter_org_id uuid
)
RETURNS TABLE (
  id uuid,
  candidate_id uuid,
  first_name text,
  last_name text,
  email text,
  resume_url text,
  linkedin_url text,
  job_id uuid,
  organization_id uuid,
  status text,
  ai_score text,
  ai_rationale text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ja.id,
    c.id AS candidate_id,
    c.first_name,
    c.last_name,
    c.email,
    c.resume_url,
    c.linkedin_url,
    ja.job_id,
    ja.organization_id,
    ja.status,
    ja.ai_score,
    ja.ai_rationale,
    1 - (ja.embedding <=> query_embedding) AS similarity
  FROM public.job_applications ja
  JOIN public.candidates c ON c.id = ja.candidate_id
  WHERE 1 - (ja.embedding <=> query_embedding) > match_threshold
    AND ja.organization_id = filter_org_id
  ORDER BY ja.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
