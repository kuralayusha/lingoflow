-- Kullanıcı başına takip edilen kelimeler (yalnızca translate_word_analyses v0 satırına FK)
create table if not exists public.translate_user_tracked_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  word_analysis_id uuid not null references public.translate_word_analyses (id) on delete cascade,
  mastery_score numeric(5, 2) not null default 0
    check (mastery_score >= 0 and mastery_score <= 100),
  last_reviewed_at timestamptz,
  status text not null default 'learning'
    check (status in ('learning', 'mastered')),
  source_lang text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint translate_user_tracked_words_user_word_key unique (user_id, word_analysis_id)
);

create index if not exists translate_user_tracked_words_user_source_idx
  on public.translate_user_tracked_words (user_id, source_lang);

create index if not exists translate_user_tracked_words_word_idx
  on public.translate_user_tracked_words (word_analysis_id);

alter table public.translate_user_tracked_words enable row level security;

create policy "translate_user_tracked_words_select_own"
  on public.translate_user_tracked_words
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "translate_user_tracked_words_insert_own"
  on public.translate_user_tracked_words
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "translate_user_tracked_words_update_own"
  on public.translate_user_tracked_words
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "translate_user_tracked_words_delete_own"
  on public.translate_user_tracked_words
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on table public.translate_user_tracked_words to authenticated;

drop trigger if exists translate_user_tracked_words_updated_at on public.translate_user_tracked_words;
create trigger translate_user_tracked_words_updated_at
  before update on public.translate_user_tracked_words
  for each row
  execute function public.translate_profiles_set_updated_at();
