-- Kütüphaneye kelime eklerken kullanıcı takibini otomatik oluştur (translate_user_tracked_words).
alter table public.translate_profiles
  add column if not exists auto_add_to_library boolean not null default true;

comment on column public.translate_profiles.auto_add_to_library is
  'true: kelime çevirisinde kullanıcı kütüphane takibi otomatik; false: yalnızca yer imi ile.';
