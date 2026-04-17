-- Çeviri akışı v2: kaynak dil kullanım istatistiği, sınıflandırma sonrası kayıt tabloları.

-- Kullanıcı başına kaynak dil sayaçları (çeviri sıklığı; translate_profile_stats.source_lang_percentage buradan türetilir)
create table if not exists public.translate_source_lang_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  source_lang text not null
    check (char_length(source_lang) >= 2 and char_length(source_lang) <= 8),
  hit_count bigint not null default 0
    check (hit_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, source_lang)
);

create index if not exists translate_source_lang_usage_user_idx
  on public.translate_source_lang_usage (user_id);

alter table public.translate_profile_stats
  add column if not exists source_lang_percentage jsonb;

comment on column public.translate_profile_stats.source_lang_percentage is
  'Çeviri/sorgu sıklığına göre [{lang, percent}, ...] azalan sıra; null veya boş = henüz veri yok.';

-- Sayaç artır + yüzdeleri yeniden hesapla (tüm diller; _build_lang_percent_json migration 014)
create or replace function public.increment_translate_source_lang_usage(
  p_user_id uuid,
  p_lang text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  lang text := lower(trim(p_lang));
  total_w bigint;
  langs text[];
  cnts bigint[];
begin
  if p_user_id is null or lang is null or length(lang) < 2 or length(lang) > 8 then
    return;
  end if;

  insert into public.translate_source_lang_usage (user_id, source_lang, hit_count)
  values (p_user_id, lang, 1)
  on conflict (user_id, source_lang) do update set
    hit_count = public.translate_source_lang_usage.hit_count + 1,
    updated_at = now();

  select coalesce(sum(hit_count), 0) into total_w
  from public.translate_source_lang_usage
  where user_id = p_user_id;

  if total_w <= 0 then
    update public.translate_profile_stats
    set
      source_lang_percentage = null,
      updated_at = now()
    where user_id = p_user_id;
    return;
  end if;

  select
    coalesce(array_agg(source_lang order by hit_count desc, source_lang asc), array[]::text[]),
    coalesce(array_agg(hit_count order by hit_count desc, source_lang asc), array[]::bigint[])
  into langs, cnts
  from public.translate_source_lang_usage
  where user_id = p_user_id;

  update public.translate_profile_stats
  set
    source_lang_percentage = public._build_lang_percent_json(langs, cnts, total_w),
    updated_at = now()
  where user_id = p_user_id;
end;
$$;

revoke all on function public.increment_translate_source_lang_usage(uuid, text) from public;
grant execute on function public.increment_translate_source_lang_usage(uuid, text) to service_role;

revoke all on table public.translate_source_lang_usage from public;
grant all on table public.translate_source_lang_usage to service_role;

-- —— Analiz tabloları (kullanıcıya özel; is_private topluluk için filtre)

create table if not exists public.translate_paragraph_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_lang text not null
    check (char_length(source_lang) >= 2 and char_length(source_lang) <= 8),
  target_lang text not null
    check (char_length(target_lang) >= 2 and char_length(target_lang) <= 8),
  original_text text not null,
  content_fingerprint text not null
    check (char_length(content_fingerprint) = 64),
  is_private boolean not null default false,
  ai_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists translate_paragraph_analyses_user_fp_idx
  on public.translate_paragraph_analyses (user_id, content_fingerprint, target_lang);

create table if not exists public.translate_sentence_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_lang text not null
    check (char_length(source_lang) >= 2 and char_length(source_lang) <= 8),
  target_lang text not null
    check (char_length(target_lang) >= 2 and char_length(target_lang) <= 8),
  original_text text not null,
  content_fingerprint text not null
    check (char_length(content_fingerprint) = 64),
  is_private boolean not null default false,
  ai_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists translate_sentence_analyses_user_fp_idx
  on public.translate_sentence_analyses (user_id, content_fingerprint, target_lang);

create table if not exists public.translate_phrase_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_lang text not null
    check (char_length(source_lang) >= 2 and char_length(source_lang) <= 8),
  target_lang text not null
    check (char_length(target_lang) >= 2 and char_length(target_lang) <= 8),
  original_text text not null,
  content_fingerprint text not null
    check (char_length(content_fingerprint) = 64),
  is_private boolean not null default false,
  ai_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists translate_phrase_analyses_user_fp_idx
  on public.translate_phrase_analyses (user_id, content_fingerprint, target_lang);

create table if not exists public.translate_dictionary_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_lang text not null
    check (char_length(source_lang) >= 2 and char_length(source_lang) <= 8),
  target_lang text not null
    check (char_length(target_lang) >= 2 and char_length(target_lang) <= 8),
  original_text text not null,
  content_fingerprint text not null
    check (char_length(content_fingerprint) = 64),
  is_private boolean not null default false,
  ai_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists translate_dictionary_entries_user_fp_idx
  on public.translate_dictionary_entries (user_id, content_fingerprint, target_lang);

-- RLS: yalnızca kendi satırlarını okuyabilir (yazma service_role)
alter table public.translate_paragraph_analyses enable row level security;
alter table public.translate_sentence_analyses enable row level security;
alter table public.translate_phrase_analyses enable row level security;
alter table public.translate_dictionary_entries enable row level security;

drop policy if exists "translate_paragraph_analyses_select_own" on public.translate_paragraph_analyses;
create policy "translate_paragraph_analyses_select_own"
  on public.translate_paragraph_analyses
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "translate_sentence_analyses_select_own" on public.translate_sentence_analyses;
create policy "translate_sentence_analyses_select_own"
  on public.translate_sentence_analyses
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "translate_phrase_analyses_select_own" on public.translate_phrase_analyses;
create policy "translate_phrase_analyses_select_own"
  on public.translate_phrase_analyses
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "translate_dictionary_entries_select_own" on public.translate_dictionary_entries;
create policy "translate_dictionary_entries_select_own"
  on public.translate_dictionary_entries
  for select
  to authenticated
  using (auth.uid() = user_id);

grant select on table public.translate_paragraph_analyses to authenticated;
grant select on table public.translate_sentence_analyses to authenticated;
grant select on table public.translate_phrase_analyses to authenticated;
grant select on table public.translate_dictionary_entries to authenticated;

grant all on table public.translate_paragraph_analyses to service_role;
grant all on table public.translate_sentence_analyses to service_role;
grant all on table public.translate_phrase_analyses to service_role;
grant all on table public.translate_dictionary_entries to service_role;

drop trigger if exists translate_paragraph_analyses_updated_at on public.translate_paragraph_analyses;
create trigger translate_paragraph_analyses_updated_at
  before update on public.translate_paragraph_analyses
  for each row
  execute function public.translate_profiles_set_updated_at();

drop trigger if exists translate_sentence_analyses_updated_at on public.translate_sentence_analyses;
create trigger translate_sentence_analyses_updated_at
  before update on public.translate_sentence_analyses
  for each row
  execute function public.translate_profiles_set_updated_at();

drop trigger if exists translate_phrase_analyses_updated_at on public.translate_phrase_analyses;
create trigger translate_phrase_analyses_updated_at
  before update on public.translate_phrase_analyses
  for each row
  execute function public.translate_profiles_set_updated_at();

drop trigger if exists translate_dictionary_entries_updated_at on public.translate_dictionary_entries;
create trigger translate_dictionary_entries_updated_at
  before update on public.translate_dictionary_entries
  for each row
  execute function public.translate_profiles_set_updated_at();
