-- Kullanıcı profili (auth.users ile 1:1). Yeni tablolar translate_ öneki ile.
create table if not exists public.translate_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  preferred_language text not null default 'en',
  rank_point integer not null default 0,
  name text not null default '',
  lastname text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists translate_profiles_email_idx on public.translate_profiles (lower(email));

-- Mevcut auth kullanıcıları için profil satırı (trigger yalnızca yeni insert’lerde çalışır)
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

-- Yeni kayıtta profil satırı; raw_user_meta_data'dan ad/soyad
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

-- E-posta auth tarafında değişince profili senkronize et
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
