-- ----------------------------------------------------------------------------
-- MIGRATION: Normalize Candidates into Candidates + Job Applications
-- ----------------------------------------------------------------------------

-- 1. Create the new Junction Table
CREATE TABLE public.job_applications (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    candidate_id uuid NOT NULL REFERENCES public.candidates(id) ON DELETE CASCADE,
    job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'Applied',
    source text NOT NULL DEFAULT 'Direct Application',
    ai_score text NULL,
    ai_rationale text NULL,
    assessment_responses jsonb NULL,
    embedding extensions.vector NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    hired_at timestamp with time zone NULL,
    CONSTRAINT job_applications_pkey PRIMARY KEY (id),
    CONSTRAINT unique_candidate_job UNIQUE (candidate_id, job_id)
) TABLESPACE pg_default;

-- 2. Clean up the old array-based candidates table
-- NOTE: If you care about retaining old candidate application data, you must manually run an INSERT INTO job_applications SELECT ... here before dropping columns.
-- Assuming dev environment refresh based on previous array change:

ALTER TABLE public.candidates DROP COLUMN IF EXISTS job_id;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS status;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS ai_score;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS ai_rationale;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS assessment_responses;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS source;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS organization_id;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS hired_at;
ALTER TABLE public.candidates DROP COLUMN IF EXISTS embedding;
