-- Whether translating a word tracks it in the user's library (translate_user_tracked_words).
alter table public.translate_profiles
  add column if not exists auto_add_to_library boolean not null default true;

comment on column public.translate_profiles.auto_add_to_library is
  'true: track automatically on word translation; false: only with the bookmark.';
