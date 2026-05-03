-- Create a default organization if one doesn't exist
INSERT INTO public.organizations (id, name, domain, linkedin_url, employees, industry, logo, website, settings, created_at, updated_at)
SELECT 
    gen_random_uuid(), 
    'Demo Corp', 
    'demo.com', 
    'https://linkedin.com/company/demo', 
    '51-200', 
    'Technology', 
    'https://via.placeholder.com/150', 
    'https://demo.com', 
    '{}', 
    now(), 
    now()
WHERE NOT EXISTS (SELECT 1 FROM public.organizations LIMIT 1);

-- Get the ID of the (first) organization
DO $$
DECLARE
    org_id uuid;
    dept_id uuid;
BEGIN
    SELECT id INTO org_id FROM public.organizations LIMIT 1;

    -- Create a default department "Engineering" if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM public.departments WHERE name = 'Engineering' AND organization_id = org_id::text) THEN
        INSERT INTO public.departments (id, name, "membercount", organization_id, "managerid", "parent_department_id")
        VALUES (gen_random_uuid(), 'Engineering', 5, org_id::text, '', '')
        RETURNING id INTO dept_id;
    END IF;
    
    -- Create "Product" department
    IF NOT EXISTS (SELECT 1 FROM public.departments WHERE name = 'Product' AND organization_id = org_id::text) THEN
        INSERT INTO public.departments (id, name, "membercount", organization_id, "managerid", "parent_department_id")
        VALUES (gen_random_uuid(), 'Product', 3, org_id::text, '', '');
    END IF;

END $$;
