-- Postgres grants EXECUTE on functions to PUBLIC by default, and Supabase also
-- grants it to anon and authenticated. Revoke that for every SECURITY DEFINER
-- function of this app, then grant back only what is used.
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

-- Called with the user's session; the function checks auth.uid() itself.
grant execute on function public.ensure_translate_profile_stats(uuid) to authenticated;
