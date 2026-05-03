-- IMPORTANT: vector extension must already be enabled (it is).
-- We need to update the dimensionality of the embedding columns from 768 to 3072.
-- Note: Changing vector dimensions usually requires dropping and recreating constraints/indexes involving the column if they enforce dimensions,
-- or just casting if check constraints are not strict. However, the vector type in pgvector enforces dimensions.
-- We must alter the column type.

BEGIN;

-- 1. Jobs Table
-- Drop index if exists to avoid issues during type change (though ALTER COLUMN might handle it or fail)
DROP INDEX IF EXISTS jobs_embedding_idx;

-- Alter the column type
ALTER TABLE public.jobs ALTER COLUMN embedding TYPE vector(3072);

-- Re-create index (IVFFlat or HNSW - using HNSW for better performance/recall trade-off usually, or just standard for now)
-- CREATE INDEX jobs_embedding_idx ON public.jobs USING hnsw (embedding vector_cosine_ops);
-- Commenting out index creation for now to ensure data can be inserted first without index build overhead/errors on empty data.
-- Indexes can be added later or purely via migration if needed for performance.


-- 2. Candidates Table
DROP INDEX IF EXISTS candidates_embedding_idx;
ALTER TABLE public.candidates ALTER COLUMN embedding TYPE vector(3072);
-- CREATE INDEX candidates_embedding_idx ON public.candidates USING hnsw (embedding vector_cosine_ops);

COMMIT;
