-- Add meeting_url column to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS meeting_url TEXT;

-- Verify it exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'users' AND column_name = 'meeting_url';
