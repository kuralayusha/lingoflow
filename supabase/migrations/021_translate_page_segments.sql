-- Page translate: global sentence translation cache (cross-user / cross-page reuse).
-- Lookup key: segment_hash (SHA-256 of NFKC-normalized source text) + target_lang.
-- page_url_hash is optional telemetry only — not part of uniqueness.

create table if not exists public.translate_page_segments (
  id uuid primary key default gen_random_uuid(),
  segment_hash text not null
    check (char_length(segment_hash) = 64),
  page_url_hash text
    check (page_url_hash is null or char_length(page_url_hash) = 64),
  source_lang text
    check (source_lang is null or (char_length(source_lang) between 2 and 8)),
  target_lang text not null
    check (char_length(target_lang) between 2 and 8),
  source_text text not null
    check (char_length(source_text) between 1 and 800),
  translation text not null
    check (char_length(translation) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint translate_page_segments_hash_target_key
    unique (segment_hash, target_lang)
);

create index if not exists translate_page_segments_target_hash_idx
  on public.translate_page_segments (target_lang, segment_hash);

create index if not exists translate_page_segments_page_url_hash_idx
  on public.translate_page_segments (page_url_hash)
  where page_url_hash is not null;

alter table public.translate_page_segments enable row level security;

-- Shared cache: authenticated users may read; writes via service_role (API admin client).
drop policy if exists "translate_page_segments_select_authenticated"
  on public.translate_page_segments;
create policy "translate_page_segments_select_authenticated"
  on public.translate_page_segments
  for select
  to authenticated
  using (true);

grant select on table public.translate_page_segments to authenticated;
grant all on table public.translate_page_segments to service_role;

drop trigger if exists translate_page_segments_updated_at
  on public.translate_page_segments;
create trigger translate_page_segments_updated_at
  before update on public.translate_page_segments
  for each row
  execute function public.translate_profiles_set_updated_at();

comment on table public.translate_page_segments is
  'Page-translate sentence cache: global reuse by segment_hash + target_lang (no user_id).';
comment on column public.translate_page_segments.segment_hash is
  'SHA-256 hex of NFKC-normalized source sentence (whitespace collapsed).';
comment on column public.translate_page_segments.page_url_hash is
  'Optional SHA-256 of normalized page URL (origin+pathname) for analytics; not unique.';
