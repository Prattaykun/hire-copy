-- Update the handle_new_user function to assign default organization
create or replace function public.handle_new_user()
returns trigger as $$
declare
  default_org_id uuid;
begin
  -- Get the first organization ID (assuming single tenant / default org for now)
  select id into default_org_id from public.organizations limit 1;

  insert into public.users (id, email, name, role, avatar_url, organization_id)
  values (
    new.id, 
    new.email, 
    new.raw_user_meta_data->>'name', 
    coalesce(new.raw_user_meta_data->>'role', 'candidate'), 
    new.raw_user_meta_data->>'avatar_url',
    default_org_id
  );
  return new;
end;
$$ language plpgsql security definer;

-- Also update any existing users that are still NULL (just in case)
DO $$
DECLARE
    org_id uuid;
BEGIN
    SELECT id INTO org_id FROM public.organizations LIMIT 1;
    UPDATE public.users 
    SET organization_id = org_id 
    WHERE organization_id IS NULL;
END $$;
