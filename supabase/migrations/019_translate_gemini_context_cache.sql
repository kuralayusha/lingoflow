-- Gemini explicit context cache state — tracks `cachedContents/<id>` resources
-- created with `caches.create`, by cache key.
--
-- Anahtar: (model, mode, target_lang, prompt_version)
--   * model           : env GEMINI_MODEL — separate cache per version.
--   * mode            : 'text' (/api/translate) | 'photo' (/api/translate-photo)
--   * target_lang     : learner target language — its directive is part of the
--                       static block, hence a separate key.
--   * prompt_version  : constant in src/lib/translate-prompts/version.ts;
--                       bumped when the prompt changes → old cache bypassed.
--
-- Lifecycle: 24 h TTL (on Gemini); `expires_at` equals Google's `expireTime`.
-- Expired rows are recreated by getOrCreateContextCache (UPDATE)
-- or deleted on 404.

create table if not exists public.translate_gemini_context_cache (
  id uuid primary key default gen_random_uuid(),
  cache_name text not null
    check (char_length(cache_name) between 1 and 256),
  model text not null
    check (char_length(model) between 1 and 128),
  mode text not null
    check (mode in ('text', 'photo')),
  target_lang text not null
    check (char_length(target_lang) between 2 and 8),
  prompt_version text not null
    check (char_length(prompt_version) between 1 and 64),
  display_name text,
  token_count integer
    check (token_count is null or token_count >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- One active cache row per key.
create unique index if not exists translate_gemini_context_cache_key_uniq
  on public.translate_gemini_context_cache (model, mode, target_lang, prompt_version);

-- For sweep / expiry queries.
create index if not exists translate_gemini_context_cache_expires_at_idx
  on public.translate_gemini_context_cache (expires_at);

alter table public.translate_gemini_context_cache enable row level security;

-- Backend-internal table: service_role only.
-- No policy for authenticated/anon → blocked by default.
grant all on table public.translate_gemini_context_cache to service_role;

comment on table public.translate_gemini_context_cache is
  'Maps (model, mode, target_lang, prompt_version) → cachedContents/<id> for the Gemini explicit context cache. Backend-internal.';
comment on column public.translate_gemini_context_cache.cache_name is
  'Full resource name returned by Google (e.g. ''cachedContents/abc123''), passed to config.cachedContent.';
comment on column public.translate_gemini_context_cache.expires_at is
  'expireTime from the Google API (UTC). Refreshed at least 60 s before expiry.';
comment on column public.translate_gemini_context_cache.prompt_version is
  'TRANSLATE_PROMPT_VERSION from src/lib/translate-prompts/version.ts; bumped on prompt changes.';
