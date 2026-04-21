-- Gemini context caching desteği: translate_ai_token_consumption_log tablosuna
-- cache'den gelen input tokenları ve indirimli fiyatlandırma kolonları ekle.
-- Google, cache'lenmiş input tokenlarını ~%25 indirimli faturalar — gerçek maliyet
-- analizini doğru yapabilmek için bu değerleri ayrı tutuyoruz.
--
-- Hesap şeması:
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
  'Gemini context caching: input tokenlarının kaç tanesi cache''den geldi (indirimli fiyatlandırıldı).';
comment on column public.translate_ai_token_consumption_log.cached_input_price_per_1m_usd is
  'Cache''den gelen input tokenları için $/1M (env GEMINI_CACHED_INPUT_PRICE_PER_1M_USD; genelde full input''un ~%25''i).';
comment on column public.translate_ai_token_consumption_log.cached_input_cost_usd is
  'Cache''den gelen input tokenlarının USD maliyeti — input_cost_usd ile birlikte total_cost_usd''yi oluşturur.';
