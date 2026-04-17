-- Geri alma: migrations/015_translate_flow_v2.sql
--
-- Bu dosya Supabase migration zincirine DAHİL DEĞİLDİR; yalnızca 015’i
-- üretim/staging’de geri almak için elle çalıştırın (SQL Editor veya psql).
--
-- Uyarı: Aşağıdaki tablolar silinir; içindeki tüm satırlar kalıcı olarak gider.
-- İsterseniz önce yedek: pg_dump -t 'public.translate_*' ...

begin;

-- Analiz tabloları (RLS/policy/trigger tablo ile birlikte düşer)
drop table if exists public.translate_dictionary_entries cascade;
drop table if exists public.translate_phrase_analyses cascade;
drop table if exists public.translate_sentence_analyses cascade;
drop table if exists public.translate_paragraph_analyses cascade;

-- translate_source_lang_usage tablosuna bağımlı; tablodan önce kaldırılmalı
drop function if exists public.increment_translate_source_lang_usage(uuid, text);

drop table if exists public.translate_source_lang_usage cascade;

alter table public.translate_profile_stats
  drop column if exists source_lang_percentage;

commit;
