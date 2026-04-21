-- AI token consumption log: her Gemini çağrısında token/maliyet verilerini kaydet.
-- Amaç: maliyet araştırması ve kullanım analizi. Her kayıt tek bir başarılı AI çağrısını temsil eder.

create table if not exists public.translate_ai_token_consumption_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  api_path text not null
    check (char_length(api_path) between 1 and 128),
  model text not null
    check (char_length(model) between 1 and 128),
  kind text
    check (kind is null or kind in ('word', 'sentence', 'phrase', 'paragraph')),
  source_lang text
    check (source_lang is null or (char_length(source_lang) between 2 and 8)),
  target_lang text
    check (target_lang is null or (char_length(target_lang) between 2 and 8)),
  selected_text text not null default '',
  is_from_image boolean not null default false,
  prompt_token_count integer not null default 0
    check (prompt_token_count >= 0),
  candidates_token_count integer not null default 0
    check (candidates_token_count >= 0),
  total_token_count integer not null default 0
    check (total_token_count >= 0),
  thought_token_count integer
    check (thought_token_count is null or thought_token_count >= 0),
  input_price_per_1m_usd numeric(12, 6) not null default 0
    check (input_price_per_1m_usd >= 0),
  output_price_per_1m_usd numeric(12, 6) not null default 0
    check (output_price_per_1m_usd >= 0),
  input_cost_usd numeric(14, 8) not null default 0
    check (input_cost_usd >= 0),
  output_cost_usd numeric(14, 8) not null default 0
    check (output_cost_usd >= 0),
  total_cost_usd numeric(14, 8) not null default 0
    check (total_cost_usd >= 0),
  finish_reason text,
  from_cache boolean not null default false,
  raw_usage_metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists translate_ai_token_consumption_log_user_created_idx
  on public.translate_ai_token_consumption_log (user_id, created_at desc);

create index if not exists translate_ai_token_consumption_log_model_created_idx
  on public.translate_ai_token_consumption_log (model, created_at desc);

create index if not exists translate_ai_token_consumption_log_api_path_created_idx
  on public.translate_ai_token_consumption_log (api_path, created_at desc);

alter table public.translate_ai_token_consumption_log enable row level security;

drop policy if exists "translate_ai_token_consumption_log_select_own" on public.translate_ai_token_consumption_log;
create policy "translate_ai_token_consumption_log_select_own"
  on public.translate_ai_token_consumption_log
  for select
  to authenticated
  using (auth.uid() = user_id);

grant select on table public.translate_ai_token_consumption_log to authenticated;
grant all on table public.translate_ai_token_consumption_log to service_role;

comment on table public.translate_ai_token_consumption_log is
  'Her başarılı AI çağrısı için token/maliyet/model/seçili metin kaydı (maliyet analizi).';
comment on column public.translate_ai_token_consumption_log.model is
  'Gemini response.modelVersion (dinamik). Yanıtta yoksa env GEMINI_MODEL fallback.';
comment on column public.translate_ai_token_consumption_log.selected_text is
  '/api/translate için kullanıcı metni; /api/translate-photo için AI''ın görüntüden çıkardığı metin.';
comment on column public.translate_ai_token_consumption_log.raw_usage_metadata is
  'Gemini usageMetadata kopyası (promptTokensDetails, thoughtsTokenCount vs. ileride kullanılmak için).';
