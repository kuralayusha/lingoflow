-- User profile (1:1 with auth.users). New tables use the translate_ prefix.
create table if not exists public.translate_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  preferred_language text not null default 'en',
  name text not null default '',
  lastname text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists translate_profiles_email_idx on public.translate_profiles (lower(email));

-- Profile rows for existing auth users (the trigger only covers new inserts)
insert into public.translate_profiles (id, email, name, lastname)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(nullif(trim(u.raw_user_meta_data->>'name'), ''), ''),
  coalesce(nullif(trim(u.raw_user_meta_data->>'lastname'), ''), '')
from auth.users u
where not exists (
  select 1 from public.translate_profiles p where p.id = u.id
)
on conflict (id) do nothing;

alter table public.translate_profiles enable row level security;

create policy "translate_profiles_select_own"
  on public.translate_profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "translate_profiles_insert_own"
  on public.translate_profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "translate_profiles_update_own"
  on public.translate_profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

grant select, insert, update on table public.translate_profiles to authenticated;

-- Profile row on sign-up; first/last name from raw_user_meta_data
create or replace function public.translate_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.translate_profiles (id, email, name, lastname)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), ''),
    coalesce(nullif(trim(new.raw_user_meta_data->>'lastname'), ''), '')
  );
  return new;
end;
$$;

drop trigger if exists on_translate_auth_user_created on auth.users;
create trigger on_translate_auth_user_created
  after insert on auth.users
  for each row
  execute function public.translate_handle_new_user();

-- Sync the profile when the email changes in auth
create or replace function public.translate_sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.translate_profiles
    set email = coalesce(new.email, ''),
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_translate_auth_user_email_updated on auth.users;
create trigger on_translate_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function public.translate_sync_profile_email();

create or replace function public.translate_profiles_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists translate_profiles_updated_at on public.translate_profiles;
create trigger translate_profiles_updated_at
  before update on public.translate_profiles
  for each row
  execute function public.translate_profiles_set_updated_at();
