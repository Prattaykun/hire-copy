drop policy if exists "Enable update for creators" on public.jobs;

create policy "Allow HR/Admin role-based job updates"
on public.jobs
as permissive
for update
to authenticated
using (
  exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role in ('Super Admin', 'HR Head', 'HR Manager')
      and public.jobs.organization_id = any(u.organization_id)
  )
)
with check (
  exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role in ('Super Admin', 'HR Head', 'HR Manager')
      and public.jobs.organization_id = any(u.organization_id)
  )
);
