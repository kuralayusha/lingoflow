-- Kaynak dil tercihi (NULL = otomatik algılama)
alter table public.translate_profiles
  add column if not exists source_language text;

comment on column public.translate_profiles.source_language is
  'ISO 639-1 kaynak dil tercihi; NULL = otomatik algılama';
