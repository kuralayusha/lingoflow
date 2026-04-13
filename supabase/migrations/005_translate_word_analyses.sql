-- Paylaşımlı kelime analizi önbelleği (yalnızca word tipi; sürüm 0 = genel önbellek, >0 = premium yenileme)
create table if not exists public.translate_word_analyses (
  id uuid primary key default gen_random_uuid(),
  term text not null,
  source_lang text not null,
  target_lang text not null,
  meaning_json jsonb not null,
  is_premium_analysis boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null,
  constraint translate_word_analyses_version_term_key
    unique (term, source_lang, target_lang, version)
);

create index if not exists translate_word_analyses_term_idx
  on public.translate_word_analyses (term);

create index if not exists translate_word_analyses_lookup_v0_idx
  on public.translate_word_analyses (term, source_lang, target_lang)
  where version = 0;

alter table public.translate_word_analyses enable row level security;

-- Authenticated kullanıcılar paylaşımlı önbelleği okuyabilir (yazma yalnızca service role / API)
create policy "translate_word_analyses_select_authenticated"
  on public.translate_word_analyses
  for select
  to authenticated
  using (true);

grant select on table public.translate_word_analyses to authenticated;

drop trigger if exists translate_word_analyses_updated_at on public.translate_word_analyses;
create trigger translate_word_analyses_updated_at
  before update on public.translate_word_analyses
  for each row
  execute function public.translate_profiles_set_updated_at();
