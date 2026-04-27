-- Quiz soruları: kelime bazlı fill-in-the-blank, global paylaşımlı önbellek
create table if not exists public.translate_quiz_questions (
  id               uuid primary key default gen_random_uuid(),
  word_analysis_id uuid not null references public.translate_word_analyses(id) on delete cascade,
  question_text    text not null,
  correct_answer   text not null,
  distractors      jsonb not null default '[]'::jsonb,
  pos              text,
  register         text,
  source_lang      text not null,
  target_lang      text not null,
  example_index    integer not null,
  difficulty_score numeric(5,2) not null default 50,
  created_at       timestamptz not null default now(),
  constraint translate_quiz_questions_word_example_key
    unique (word_analysis_id, example_index)
);

create index if not exists translate_quiz_questions_word_analysis_idx
  on public.translate_quiz_questions (word_analysis_id);

create index if not exists translate_quiz_questions_lang_pos_idx
  on public.translate_quiz_questions (source_lang, target_lang, pos);

alter table public.translate_quiz_questions enable row level security;

-- Authenticated kullanıcılar okuyabilir (global paylaşımlı önbellek)
create policy "translate_quiz_questions_select_authenticated"
  on public.translate_quiz_questions
  for select
  to authenticated
  using (true);

grant select on table public.translate_quiz_questions to authenticated;
