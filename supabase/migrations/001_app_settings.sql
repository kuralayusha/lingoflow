-- Tek satır global ayar (id = 1). Service role ile sunucudan erişim.
create table if not exists public.app_settings (
  id integer primary key check (id = 1),
  target_language text not null default 'en',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, target_language)
values (1, 'en')
on conflict (id) do nothing;
