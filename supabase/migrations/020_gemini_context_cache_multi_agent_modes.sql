-- Expand translate_gemini_context_cache.mode for multi-agent skill caches.
-- Existing: 'text' | 'photo'
-- New: ma_chef, ma_translate, ma_breakdown, … (prefix ma_)

alter table public.translate_gemini_context_cache
  drop constraint if exists translate_gemini_context_cache_mode_check;

alter table public.translate_gemini_context_cache
  add constraint translate_gemini_context_cache_mode_check
  check (
    mode in ('text', 'photo')
    or mode like 'ma_%'
  );

comment on column public.translate_gemini_context_cache.mode is
  'Cache lane: text | photo | ma_<skill|chef|photo_chef> for multi-agent translate path.';
