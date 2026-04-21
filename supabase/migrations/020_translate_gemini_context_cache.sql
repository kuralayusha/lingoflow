-- Gemini explicit context cache state — `caches.create` ile sunucu tarafında
-- üretilen `cachedContents/<id>` kaynaklarının cache anahtarına göre takibi.
--
-- Anahtar: (model, mode, target_lang, prompt_version)
--   * model           : env GEMINI_MODEL — sürüm değişince ayrı cache.
--   * mode            : 'text' (/api/translate) | 'photo' (/api/translate-photo)
--   * target_lang     : kullanıcının hedef dili — prompt'ta target-lang yönergesi
--                       statik bloğa gömülü olduğundan ayrı cache anahtarı.
--   * prompt_version  : src/lib/translate-prompts/version.ts içindeki sabit;
--                       prompt metni değişince bump edilir → eski cache by-pass.
--
-- Yaşam döngüsü: TTL 24 saat (Gemini tarafında); `expires_at` Google'ın döndüğü
-- `expireTime` ile aynıdır. Süresi dolmuş satırlar getOrCreateContextCache
-- çağrısında yeniden oluşturulur (UPDATE) veya 404 alındığında silinir.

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

-- Aynı anahtar için tek aktif cache satırı.
create unique index if not exists translate_gemini_context_cache_key_uniq
  on public.translate_gemini_context_cache (model, mode, target_lang, prompt_version);

-- Süpürme/expiry sorguları için.
create index if not exists translate_gemini_context_cache_expires_at_idx
  on public.translate_gemini_context_cache (expires_at);

alter table public.translate_gemini_context_cache enable row level security;

-- Backend-internal tablo: yalnızca service_role yazabilir/okuyabilir.
-- Authenticated/anon için politika yok → varsayılan olarak engellenir.
grant all on table public.translate_gemini_context_cache to service_role;

comment on table public.translate_gemini_context_cache is
  'Gemini explicit context cache (caches.create) için (model, mode, target_lang, prompt_version) → cachedContents/<id> eşlemesi. Backend-internal.';
comment on column public.translate_gemini_context_cache.cache_name is
  'Google''ın döndüğü tam kaynak adı (örn. ''cachedContents/abc123''). config.cachedContent''a verilir.';
comment on column public.translate_gemini_context_cache.expires_at is
  'Google API''den dönen expireTime (UTC). Süresi dolmadan en az 60 sn önce yenilenir.';
comment on column public.translate_gemini_context_cache.prompt_version is
  'src/lib/translate-prompts/version.ts içindeki TRANSLATE_PROMPT_VERSION; prompt metni değişince bump → eski cache by-pass.';
