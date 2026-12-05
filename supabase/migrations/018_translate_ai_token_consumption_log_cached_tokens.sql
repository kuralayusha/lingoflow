-- Gemini context caching support: adds cached input token and discounted price
-- columns to translate_ai_token_consumption_log.
-- Google bills cached input tokens at a discount, so these values are stored
-- separately for accurate cost analysis.
--
-- Calculation:
--   uncached_tokens = prompt_token_count - cached_content_token_count
--   input_cost_usd        = uncached_tokens * input_price_per_1m_usd / 1M   (tam fiyat)
--   cached_input_cost_usd = cached_content_token_count * cached_input_price_per_1m_usd / 1M
--   total_cost_usd        = input_cost_usd + cached_input_cost_usd + output_cost_usd

alter table public.translate_ai_token_consumption_log
  add column if not exists cached_content_token_count integer not null default 0;

alter table public.translate_ai_token_consumption_log
  drop constraint if exists translate_ai_token_consumption_log_cached_content_token_count_check;
alter table public.translate_ai_token_consumption_log
  add constraint translate_ai_token_consumption_log_cached_content_token_count_check
  check (cached_content_token_count >= 0);

alter table public.translate_ai_token_consumption_log
  add column if not exists cached_input_price_per_1m_usd numeric(12, 6) not null default 0;

alter table public.translate_ai_token_consumption_log
  drop constraint if exists translate_ai_token_consumption_log_cached_input_price_check;
alter table public.translate_ai_token_consumption_log
  add constraint translate_ai_token_consumption_log_cached_input_price_check
  check (cached_input_price_per_1m_usd >= 0);

alter table public.translate_ai_token_consumption_log
  add column if not exists cached_input_cost_usd numeric(14, 8) not null default 0;

alter table public.translate_ai_token_consumption_log
  drop constraint if exists translate_ai_token_consumption_log_cached_input_cost_check;
alter table public.translate_ai_token_consumption_log
  add constraint translate_ai_token_consumption_log_cached_input_cost_check
  check (cached_input_cost_usd >= 0);

comment on column public.translate_ai_token_consumption_log.cached_content_token_count is
  'Gemini context caching: input tokens served from the cache (billed at a discount).';
comment on column public.translate_ai_token_consumption_log.cached_input_price_per_1m_usd is
  '$/1M for cached input tokens (env GEMINI_CACHED_INPUT_PRICE_PER_1M_USD).';
comment on column public.translate_ai_token_consumption_log.cached_input_cost_usd is
  'USD cost of cached input tokens — together with input_cost_usd part of total_cost_usd.';
