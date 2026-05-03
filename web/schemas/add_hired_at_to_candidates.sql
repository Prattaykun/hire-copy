-- Add hired_at timestamp to candidates table to support Time-to-Hire analytics on the HR Head dashboard
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS hired_at timestamp with time zone;

-- Add a trigger function to auto-update hired_at when status changes to 'hired' (optional, but recommended)
CREATE OR REPLACE FUNCTION public.set_candidate_hired_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'hired' AND OLD.status != 'hired' THEN
    NEW.hired_at = timezone('utc'::text, now());
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_candidate_hired ON candidates;

CREATE TRIGGER on_candidate_hired
  BEFORE UPDATE ON candidates
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_candidate_hired_at();
