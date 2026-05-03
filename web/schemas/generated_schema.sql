-- Auto-generated schema based on Pydantic models
-- Generated at: 2026-02-13T21:57:20.844674

-- Content from extensions.sql
-- Enable pgvector extension for embeddings
create extension if not exists vector;


create table if not exists organizations (
id uuid primary key not null,
name text  not null,
domain text  not null,
linkedin_url text  not null,
employees text  not null,
industry text  not null,
logo text  not null,
website text  not null,
settings text  not null,
created_at timestamp with time zone  not null,
updated_at timestamp with time zone  not null
);
alter table organizations enable row level security;
create policy "Enable read access for all users" on organizations for select using (true);

create table if not exists departments (
id uuid primary key not null,
name text  not null,
memberCount integer  not null,
organization_id text  not null,
managerId text  not null,
parent_department_id text  not null
);
alter table departments enable row level security;
create policy "Enable read access for all users" on departments for select using (true);

create table if not exists jobs (
id uuid primary key not null,
organization_id uuid  not null,
title text  not null,
description text  not null,
requirements text  not null,
status text  not null,
created_by uuid  not null,
assigned_to text  not null,
hiring_manager_id text  not null,
embedding vector(768)  not null,
created_at timestamp with time zone  not null,
updated_at timestamp with time zone  not null
);
alter table jobs enable row level security;
create policy "Enable read access for all users" on jobs for select using (true);

create table if not exists candidates (
id uuid primary key not null,
job_id uuid  not null,
email text  not null,
first_name text  not null,
last_name text  not null,
resume_url text  not null,
linkedin_url text  not null,
source text  not null,
status text  not null,
ai_score text  not null,
assessment_responses text  not null,
embedding vector(768)  not null,
created_at timestamp with time zone  not null,
updated_at timestamp with time zone  not null
);
alter table candidates enable row level security;
create policy "Enable read access for all users" on candidates for select using (true);

create table if not exists assessments (
id uuid primary key not null,
job_id uuid  not null,
questions jsonb  not null,
created_by uuid  not null,
is_active boolean  not null,
created_at timestamp with time zone  not null
);
alter table assessments enable row level security;
create policy "Enable read access for all users" on assessments for select using (true);

create table if not exists interviews (
id uuid primary key not null,
candidate_id uuid  not null,
interviewer_id uuid  not null,
scheduled_at text  not null,
duration_minutes text  not null,
meeting_url text  not null,
feedback text  not null,
status text  not null,
created_at timestamp with time zone  not null
);
alter table interviews enable row level security;
create policy "Enable read access for all users" on interviews for select using (true);


-- Content from user.sql
-- Create a table for public profiles
create table if not exists "users" (
  id uuid references auth.users on delete cascade not null primary key,
  email text not null,
  name text,
  role text default 'candidate',
  avatar_url text,
  organization_id uuid,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Set up Row Level Security (RLS)
alter table "users" enable row level security;

-- Create policies
create policy "Public profiles are viewable by everyone." on "users"
  for select using (true);

create policy "Users can insert their own profile." on "users"
  for insert with check (auth.uid() = id);

create policy "Users can update own profile." on "users"
  for update using (auth.uid() = id);

-- Function to handle new user signup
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
    ARRAY[default_org_id]
  );
  return new;
end;
$$ language plpgsql security definer;

-- Trigger the function every time a user is created
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


