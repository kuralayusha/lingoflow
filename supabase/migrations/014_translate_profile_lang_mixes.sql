-- Kullanıcı başına kaynak/hedef dil karışımı (takip edilen kelimelerden, en fazla 3 dil, yüzdeler toplam kütüphaneyi yansıtır).
-- Global hedef dil dağılımı: app_settings.global_target_lang_mix

alter table public.translate_profile_stats
  add column if not exists source_lang_mix jsonb not null default '[]'::jsonb;

alter table public.translate_profile_stats
  add column if not exists target_lang_mix jsonb not null default '[]'::jsonb;

alter table public.app_settings
  add column if not exists global_target_lang_mix jsonb not null default '[]'::jsonb;

-- Üst 3 dil için yüzdeler (toplam kelime sayısına göre; son dil kalanı 100 tamamlar)
create or replace function public._build_lang_percent_json(
  p_langs text[],
  p_counts bigint[],
  p_total bigint
)
returns jsonb
language plpgsql
immutable
as $$
declare
  n int;
  i int;
  acc int := 0;
  p int;
  out jsonb := '[]'::jsonb;
begin
  if p_total is null or p_total <= 0 then
    return '[]'::jsonb;
  end if;
  n := coalesce(array_length(p_langs, 1), 0);
  if n = 0 then
    return '[]'::jsonb;
  end if;
  for i in 1..n loop
    if i < n then
      p := floor(100.0 * p_counts[i] / p_total)::int;
      acc := acc + p;
    else
      p := 100 - acc;
    end if;
    out := out || jsonb_build_array(jsonb_build_object('lang', p_langs[i], 'percent', p));
  end loop;
  return out;
end;
$$;

create or replace function public.refresh_translate_profile_lang_mixes(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  total_w bigint;
  langs text[];
  cnts bigint[];
  langs_t text[];
  cnts_t bigint[];
begin
  select count(*) into total_w
  from public.translate_user_tracked_words
  where user_id = p_user_id;

  if total_w = 0 then
    update public.translate_profile_stats
    set
      source_lang_mix = '[]'::jsonb,
      target_lang_mix = '[]'::jsonb,
      updated_at = now()
    where user_id = p_user_id;
    return;
  end if;

  select
    coalesce(array_agg(lang order by rn), array[]::text[]),
    coalesce(array_agg(c order by rn), array[]::bigint[])
  into langs, cnts
  from (
    select
      source_lang as lang,
      c,
      row_number() over (order by c desc, source_lang asc) as rn
    from (
      select source_lang, count(*)::bigint as c
      from public.translate_user_tracked_words
      where user_id = p_user_id
      group by source_lang
    ) s
  ) x
  where rn <= 3;

  select
    coalesce(array_agg(lang order by rn), array[]::text[]),
    coalesce(array_agg(c order by rn), array[]::bigint[])
  into langs_t, cnts_t
  from (
    select
      lang,
      c,
      row_number() over (order by c desc, lang asc) as rn
    from (
      select wa.target_lang as lang, count(*)::bigint as c
      from public.translate_user_tracked_words tw
      inner join public.translate_word_analyses wa on wa.id = tw.word_analysis_id
      where tw.user_id = p_user_id
      group by wa.target_lang
    ) tg
  ) z
  where rn <= 3;

  update public.translate_profile_stats
  set
    source_lang_mix = public._build_lang_percent_json(langs, cnts, total_w),
    target_lang_mix = public._build_lang_percent_json(langs_t, cnts_t, total_w),
    updated_at = now()
  where user_id = p_user_id;
end;
$$;

create or replace function public.refresh_global_target_lang_mix()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  total_w bigint;
  langs_t text[];
  cnts_t bigint[];
begin
  select count(*) into total_w from public.translate_user_tracked_words;

  if total_w = 0 then
    update public.app_settings
    set global_target_lang_mix = '[]'::jsonb, updated_at = now()
    where id = 1;
    return;
  end if;

  select
    coalesce(array_agg(lang order by rn), array[]::text[]),
    coalesce(array_agg(c order by rn), array[]::bigint[])
  into langs_t, cnts_t
  from (
    select
      lang,
      c,
      row_number() over (order by c desc, lang asc) as rn
    from (
      select wa.target_lang as lang, count(*)::bigint as c
      from public.translate_user_tracked_words tw
      inner join public.translate_word_analyses wa on wa.id = tw.word_analysis_id
      group by wa.target_lang
    ) g
  ) h
  where rn <= 3;

  update public.app_settings
  set
    global_target_lang_mix = public._build_lang_percent_json(langs_t, cnts_t, total_w),
    updated_at = now()
  where id = 1;
end;
$$;

-- Takip istatistikleri güncellendikten sonra dil karışımlarını yenile
create or replace function public.translate_profile_stats_sync_from_tracked_words()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.translate_profile_stats (user_id, tracked_words_count, mastery_sum)
    values (new.user_id, 1, new.mastery_score)
    on conflict (user_id) do update set
      tracked_words_count = public.translate_profile_stats.tracked_words_count + 1,
      mastery_sum = public.translate_profile_stats.mastery_sum + excluded.mastery_sum,
      updated_at = now();
    perform public.refresh_translate_profile_lang_mixes(new.user_id);
    perform public.refresh_global_target_lang_mix();
    return new;
  elsif tg_op = 'UPDATE' then
    if old.mastery_score is distinct from new.mastery_score then
      update public.translate_profile_stats
      set
        mastery_sum = mastery_sum - old.mastery_score + new.mastery_score,
        updated_at = now()
      where user_id = new.user_id;
    end if;
    if old.source_lang is distinct from new.source_lang
      or old.word_analysis_id is distinct from new.word_analysis_id
      or old.user_id is distinct from new.user_id then
      perform public.refresh_translate_profile_lang_mixes(new.user_id);
      perform public.refresh_global_target_lang_mix();
      if old.user_id is distinct from new.user_id then
        perform public.refresh_translate_profile_lang_mixes(old.user_id);
      end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update public.translate_profile_stats
    set
      tracked_words_count = greatest(0, tracked_words_count - 1),
      mastery_sum = greatest(0, mastery_sum - old.mastery_score),
      updated_at = now()
    where user_id = old.user_id;

    update public.translate_profile_stats
    set mastery_sum = 0
    where user_id = old.user_id and tracked_words_count = 0;

    perform public.refresh_translate_profile_lang_mixes(old.user_id);
    perform public.refresh_global_target_lang_mix();
    return old;
  end if;
  return null;
end;
$$;

-- Topluluk: en yüksek rank, eşitlikte isim A-Z
create or replace function public.get_community_featured_leaders(p_limit integer default 5)
returns table (
  user_id uuid,
  display_name text,
  rank_point integer
)
language sql
security definer
set search_path = public
stable
as $$
  select
    p.id,
    p.name,
    s.rank_point
  from public.translate_profile_stats s
  inner join public.translate_profiles p on p.id = s.user_id
  order by s.rank_point desc, p.name asc
  limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

grant execute on function public.get_community_featured_leaders(integer) to authenticated;

-- Günün kelimesi: global havuzdan (kütüphanede yok)
create or replace function public.pick_community_word_candidate(
  p_target_lang text,
  p_source_lang text,
  p_exclude_ids uuid[]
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
stable
as $$
  select
    w.id,
    w.term,
    w.meaning_json,
    w.source_lang,
    w.target_lang
  from public.translate_word_analyses w
  where w.version = 0
    and lower(w.target_lang) = lower(trim(p_target_lang))
    and lower(w.source_lang) = lower(trim(p_source_lang))
    and coalesce(w.meaning_json->>'inputType', '') = 'word'
    and not (w.id = any (coalesce(p_exclude_ids, '{}')))
  order by random()
  limit 1;
$$;

create or replace function public.pick_community_word_any_source(
  p_target_lang text,
  p_exclude_ids uuid[]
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
stable
as $$
  select
    w.id,
    w.term,
    w.meaning_json,
    w.source_lang,
    w.target_lang
  from public.translate_word_analyses w
  where w.version = 0
    and lower(w.target_lang) = lower(trim(p_target_lang))
    and coalesce(w.meaning_json->>'inputType', '') = 'word'
    and not (w.id = any (coalesce(p_exclude_ids, '{}')))
  order by random()
  limit 1;
$$;

grant execute on function public.pick_community_word_candidate(text, text, uuid[]) to service_role;
grant execute on function public.pick_community_word_any_source(text, uuid[]) to service_role;

create or replace function public.pick_community_word_from_library(p_user_id uuid)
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
stable
as $$
  select
    w.id,
    w.term,
    w.meaning_json,
    w.source_lang,
    w.target_lang
  from public.translate_user_tracked_words tw
  inner join public.translate_word_analyses w on w.id = tw.word_analysis_id
  where tw.user_id = p_user_id
  order by random()
  limit 1;
$$;

grant execute on function public.pick_community_word_from_library(uuid) to service_role;

grant execute on function public.refresh_translate_profile_lang_mixes(uuid) to service_role;
grant execute on function public.refresh_global_target_lang_mix() to service_role;

-- Mevcut kullanıcılar: kütüphaneden dil karışımlarını doldur
do $$
declare
  r record;
begin
  for r in select user_id from public.translate_profile_stats loop
    perform public.refresh_translate_profile_lang_mixes(r.user_id);
  end loop;
  perform public.refresh_global_target_lang_mix();
end $$;
