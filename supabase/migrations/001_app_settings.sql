-- Single global settings row (id = 1). Accessed from the server with the service role.
create table if not exists public.app_settings (
  id integer primary key check (id = 1),
  target_language text not null default 'en',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, target_language)
values (1, 'en')
on conflict (id) do nothing;
