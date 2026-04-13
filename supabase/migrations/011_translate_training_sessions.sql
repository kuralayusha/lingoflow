-- Flashcard etkinlik kayıtları + rank_point artırımı (RLS ile istemci yazımı)

create table if not exists public.translate_training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_type text not null default 'flashcard'
    check (activity_type = 'flashcard'),
  pool_source text not null
    check (pool_source in ('library', 'global')),
  card_source_lang text not null,
  target_lang text not null,
  summary_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz not null default now()
);

create index if not exists translate_training_sessions_user_completed_idx
  on public.translate_training_sessions (user_id, completed_at desc);

alter table public.translate_training_sessions enable row level security;

create policy "translate_training_sessions_select_own"
  on public.translate_training_sessions
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "translate_training_sessions_insert_own"
  on public.translate_training_sessions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

grant select, insert on table public.translate_training_sessions to authenticated;

create or replace function public.increment_translate_rank_points(p_delta integer default 1)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d integer;
begin
  if auth.uid() is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  d := coalesce(p_delta, 1);
  if d < 1 or d > 100 then
    raise exception 'invalid delta' using errcode = '22003';
  end if;
  update public.translate_profile_stats
  set rank_point = rank_point + d
  where user_id = auth.uid();
end;
$$;

grant execute on function public.increment_translate_rank_points(integer) to authenticated;

-- Global havuz: rastgele kelime analizi (v0, word tipi)
create or replace function public.pick_random_global_flashcard_words(
  p_source_lang text,
  p_target_lang text,
  p_limit integer
)
returns table (
  id uuid,
  term text,
  meaning_json jsonb,
  source_lang text,
  target_lang text
)
language sql
security definer
set search_path = public
as $$
  select
    w.id,
    w.term,
    w.meaning_json,
    w.source_lang,
    w.target_lang
  from public.translate_word_analyses w
  where w.version = 0
    and lower(w.source_lang) = lower(trim(p_source_lang))
    and lower(w.target_lang) = lower(trim(p_target_lang))
    and coalesce(w.meaning_json->>'inputType', '') = 'word'
  order by random()
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

grant execute on function public.pick_random_global_flashcard_words(text, text, integer)
  to authenticated;
