-- Ensure jobs table exists check is optional. Create interviews (without job_id) first,
-- then add job_id & FK only if jobs table exists.

CREATE TABLE IF NOT EXISTS public.interviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL REFERENCES public.candidates(id) ON DELETE CASCADE,
    interviewer_id UUID NOT NULL, -- References auth.users or public.users
    meeting_url TEXT,
    status TEXT DEFAULT 'Invited',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add job_id column only if it doesn't exist
ALTER TABLE public.interviews
  ADD COLUMN IF NOT EXISTS job_id uuid;

-- Add FK constraint only if jobs table exists and constraint not present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'jobs'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.constraint_schema = kcu.constraint_schema
      WHERE tc.table_schema = 'public'
        AND tc.table_name = 'interviews'
        AND tc.constraint_type = 'FOREIGN KEY'
        AND kcu.column_name = 'job_id'
    ) THEN
      ALTER TABLE public.interviews
      ADD CONSTRAINT fk_interviews_job FOREIGN KEY (job_id) REFERENCES public.jobs(id);
    END IF;
  END IF;
END;
$$;

-- Create feedbacks table once (choose whether job_id is cascade or not; here NO CASCADE)
CREATE TABLE IF NOT EXISTS public.feedbacks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL REFERENCES public.candidates(id),
    interviewer_id UUID NOT NULL,
    job_id UUID NOT NULL REFERENCES public.jobs(id),
    rating INTEGER CHECK (rating >= 1 AND rating <= 5),
    comments TEXT,
    decision TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes after columns exist
CREATE INDEX IF NOT EXISTS idx_interviews_candidate_id ON public.interviews(candidate_id);
CREATE INDEX IF NOT EXISTS idx_interviews_job_id ON public.interviews(job_id);
CREATE INDEX IF NOT EXISTS idx_feedbacks_candidate_id ON public.feedbacks(candidate_id);
CREATE INDEX IF NOT EXISTS idx_feedbacks_job_id ON public.feedbacks(job_id);
