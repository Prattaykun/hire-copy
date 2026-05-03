-- Migration to update jobs table with new fields for HR Manager Workflow

ALTER TABLE jobs 
ADD COLUMN IF NOT EXISTS department_id uuid,
ADD COLUMN IF NOT EXISTS seniority_level text,
ADD COLUMN IF NOT EXISTS skills text[], -- Array of strings
ADD COLUMN IF NOT EXISTS salary_min integer,
ADD COLUMN IF NOT EXISTS salary_max integer,
ADD COLUMN IF NOT EXISTS salary_currency text DEFAULT 'USD',
ADD COLUMN IF NOT EXISTS is_salary_visible boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS location text,
ADD COLUMN IF NOT EXISTS work_arrangement text DEFAULT 'Onsite',
ADD COLUMN IF NOT EXISTS opening_count integer DEFAULT 1,
ADD COLUMN IF NOT EXISTS screening_questions jsonb;

-- Add foreign key constraint for department_id if departments table exists
DO $$ 
BEGIN 
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'departments') THEN
        ALTER TABLE jobs 
        ADD CONSTRAINT fk_jobs_department 
        FOREIGN KEY (department_id) 
        REFERENCES departments (id);
    END IF;
END $$;
