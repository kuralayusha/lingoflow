-- Geri alma: migrations/014_translate_flow_v2.sql
--
-- This file is NOT part of the Supabase migration chain; run it by hand only to
-- roll back the translation flow v2 migration.
--
-- Warning: the tables below are dropped; all their rows are lost permanently.
-- Back up first if needed: pg_dump -t 'public.translate_*' ...

begin;

-- Analysis tables (RLS/policies/triggers drop with the table)
drop table if exists public.translate_dictionary_entries cascade;
drop table if exists public.translate_phrase_analyses cascade;
drop table if exists public.translate_sentence_analyses cascade;
drop table if exists public.translate_paragraph_analyses cascade;

-- Depends on translate_source_lang_usage; drop it before the table
drop function if exists public.increment_translate_source_lang_usage(uuid, text);

drop table if exists public.translate_source_lang_usage cascade;

alter table public.translate_profile_stats
  drop column if exists source_lang_percentage;

commit;
