-- translate_training_sessions.activity_type kısıtını genişlet: fill_blank ekle
alter table public.translate_training_sessions
  drop constraint if exists translate_training_sessions_activity_type_check;

alter table public.translate_training_sessions
  add constraint translate_training_sessions_activity_type_check
  check (activity_type in ('flashcard', 'fill_blank'));
