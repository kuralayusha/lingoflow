-- Kullanıcı quiz girişimleri
create table if not exists public.translate_quiz_attempts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  question_id      uuid not null references public.translate_quiz_questions(id) on delete cascade,
  selected_answer  text not null,
  is_correct       boolean not null,
  response_time_ms integer,
  session_id       uuid not null,
  created_at       timestamptz not null default now()
);

create index if not exists translate_quiz_attempts_user_session_idx
  on public.translate_quiz_attempts (user_id, session_id);

create index if not exists translate_quiz_attempts_question_idx
  on public.translate_quiz_attempts (question_id);

alter table public.translate_quiz_attempts enable row level security;

create policy "translate_quiz_attempts_select_own"
  on public.translate_quiz_attempts
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "translate_quiz_attempts_insert_own"
  on public.translate_quiz_attempts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

grant select, insert on table public.translate_quiz_attempts to authenticated;
