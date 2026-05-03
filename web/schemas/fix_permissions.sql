-- Grant permissions to the 'authenticated' role
-- RLS policies control 'which' rows, but GRANTS control 'what' actions.

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON TABLE public.jobs TO authenticated;
-- GRANT ALL ON SEQUENCE public.jobs_id_seq TO authenticated; -- Removed, UUID uses no sequence

-- Verify hiring_manager_id type (optional, just to be safe)
-- ALTER TABLE public.jobs ALTER COLUMN hiring_manager_id TYPE uuid USING hiring_manager_id::uuid;
