-- Enable pgvector extension if not already enabled
create extension if not exists vector;

-- Create a function to search for candidates based on embedding similarity
create or replace function match_candidates (
  query_embedding vector(3072),
  match_threshold float,
  match_count int,
  filter_org_id uuid
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  email text,
  linkedin_url text,
  status text,
  ai_score float,
  similarity float
)
language plpgsql
as $$
begin
  return query (
    select
      c.id,
      c.first_name,
      c.last_name,
      c.email::text,
      c.linkedin_url,
      c.status::text,
      c.ai_score::float8,
      1 - (c.embedding <=> query_embedding) as similarity
    from candidates c
    where 1 - (c.embedding <=> query_embedding) > match_threshold
    and c.organization_id = filter_org_id
    order by c.embedding <=> query_embedding
    limit match_count
  );
end;
$$;
