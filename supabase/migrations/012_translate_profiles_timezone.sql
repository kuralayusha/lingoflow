-- Kullanıcının takvim günü (streak, haftalık graf): IANA saat dilimi (örn. Europe/Berlin).
alter table public.translate_profiles
  add column if not exists timezone text not null default 'UTC';

comment on column public.translate_profiles.timezone is
  'IANA timezone for calendar-day boundaries (streak, weekly chart). Stored timestamps remain UTC.';
