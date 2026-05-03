-- Relax constraints and add new fields for Job Creation

-- 1. Relax NOT NULL constraints
ALTER TABLE public.jobs ALTER COLUMN requirements DROP NOT NULL;
ALTER TABLE public.jobs ALTER COLUMN assigned_to DROP NOT NULL;
ALTER TABLE public.jobs ALTER COLUMN hiring_manager_id DROP NOT NULL;
ALTER TABLE public.jobs ALTER COLUMN seniority_level DROP NOT NULL;
ALTER TABLE public.jobs ALTER COLUMN department_id DROP NOT NULL;

-- 2. Add new columns
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS pay_period text DEFAULT 'Annual';

-- 3. Ensure defaults for existing columns
ALTER TABLE public.jobs ALTER COLUMN status SET DEFAULT 'Draft';
ALTER TABLE public.jobs ALTER COLUMN opening_count SET DEFAULT 1;
ALTER TABLE public.jobs ALTER COLUMN salary_currency SET DEFAULT 'USD';
