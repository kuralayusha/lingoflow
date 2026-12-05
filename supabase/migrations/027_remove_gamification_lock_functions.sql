-- Removes the gamification features (training sessions, quizzes, community,
-- rank points) and closes execute access on SECURITY DEFINER functions.
-- Destructive: existing training history and points are deleted.

drop function if exists public.increment_translate_rank_points(integer);
drop function if exists public.pick_random_global_flashcard_words(text, text, integer);
drop function if exists public.get_community_featured_leaders(integer);
drop function if exists public.pick_community_word_candidate(text, text, uuid[]);
drop function if exists public.pick_community_word_any_source(text, uuid[]);
drop function if exists public.pick_community_word_from_library(uuid);

drop table if exists public.translate_quiz_attempts;
drop table if exists public.translate_quiz_questions;
drop table if exists public.translate_training_sessions;

alter table public.translate_profile_stats drop column if exists rank_point;

-- Postgres grants EXECUTE to PUBLIC by default, and Supabase also grants it to
-- anon and authenticated. Revoke everything, then grant back only what is used.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and (p.proname like '%translate\_%' or p.proname = 'refresh_global_target_lang_mix')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn.signature);
    execute format('grant execute on function %s to service_role', fn.signature);
  end loop;
end $$;

-- Called by the web app with the user's session; checks auth.uid() itself.
grant execute on function public.ensure_translate_profile_stats(uuid) to authenticated;
