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
begin
  insert into public.users (id, email, name, role, avatar_url)
  values (new.id, new.email, new.raw_user_meta_data->>'name', coalesce(new.raw_user_meta_data->>'role', 'candidate'), new.raw_user_meta_data->>'avatar_url');
  return new;
end;
$$ language plpgsql security definer;

-- Trigger the function every time a user is created
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

