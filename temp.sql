-- Update the handle_new_user function to gracefully handle Google OAuth fields (full_name and picture)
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
    coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', new.email), 
    coalesce(new.raw_user_meta_data->>'role', 'candidate'), 
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'),
    default_org_id
  );
  return new;
end;
$$ language plpgsql security definer;
