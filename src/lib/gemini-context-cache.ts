import type { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  buildUnifiedTranslatePhotoStaticInstruction,
  buildUnifiedTranslateStaticInstruction,
  TRANSLATE_PROMPT_VERSION,
} from "@/lib/translate-prompts";

/** Cache modülü: (model, mode, target_lang, prompt_version) → cachedContents/<id>. */

/** Unified text/photo, or multi-agent `ma_<skill|chef>` lanes. */
export type ContextCacheMode = "text" | "photo" | (string & {});

export type ContextCacheKey = {
  model: string;
  mode: ContextCacheMode;
  targetLangCode: string;
  targetLangName: string;
  /** varsayılan olarak `TRANSLATE_PROMPT_VERSION` kullanılır. */
  promptVersion?: string;
  /**
   * When set (required for `ma_*` modes), used as the cached systemInstruction
   * instead of the unified translate static prompt.
   */
  systemInstruction?: string;
};

type CacheRow = {
  cacheName: string;
  expiresAt: Date;
  tokenCount: number | null;
};

/** Google API cache'i için güvenlik payı: expire'dan 60 sn önce yenile. */
const REFRESH_SAFETY_WINDOW_MS = 60 * 1000;

/** TTL — Google'a `ttl` alanında gönderilir (duration string). */
const CACHE_TTL_SECONDS = 24 * 60 * 60;

/** `caches.create` başarısız olduktan sonra aynı model için yeniden deneme bekleme süresi. */
const FAILED_MODEL_COOLDOWN_MS = 60 * 60 * 1000;

/**
 * Process-local negatif-cache: desteksiz / hatalı modeller için sürekli
 * `caches.create` denemek yerine 1 saat cooldown uygula. Process restart'ta
 * sıfırlanır (DB'ye yazmıyoruz çünkü modeller zamanla desteklenebilir).
 */
const failedModels = new Map<string, number>();

function isContextCacheDisabled(): boolean {
  const v = process.env.GEMINI_CONTEXT_CACHE_DISABLE?.trim() ?? "";
  return v === "1" || v.toLowerCase() === "true";
}

function isModelInCooldown(model: string): boolean {
  const until = failedModels.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    failedModels.delete(model);
    return false;
  }
  return true;
}

function markModelFailed(model: string): void {
  failedModels.set(model, Date.now() + FAILED_MODEL_COOLDOWN_MS);
}

function resolvePromptVersion(key: ContextCacheKey): string {
  return key.promptVersion ?? TRANSLATE_PROMPT_VERSION;
}

function buildDisplayName(key: ContextCacheKey): string {
  const v = resolvePromptVersion(key);
  const modeSlug = String(key.mode).replace(/[^a-z0-9_-]/gi, "_");
  return `translate-${modeSlug}-${key.targetLangCode}-v${v}`.slice(0, 128);
}

function buildStaticInstruction(key: ContextCacheKey): string {
  if (
    typeof key.systemInstruction === "string" &&
    key.systemInstruction.trim().length > 0
  ) {
    return key.systemInstruction;
  }
  const params = {
    targetLangCode: key.targetLangCode,
    targetLangName: key.targetLangName,
  };
  if (key.mode === "photo") {
    return buildUnifiedTranslatePhotoStaticInstruction(params);
  }
  if (key.mode === "text") {
    return buildUnifiedTranslateStaticInstruction(params);
  }
  throw new Error(
    `gemini-context-cache: mode=${key.mode} requires systemInstruction`,
  );
}

function parseExpireTime(raw: unknown): Date | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toOptionalInt(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
  return Math.floor(v);
}

async function selectActiveCacheRow(
  admin: SupabaseClient,
  key: ContextCacheKey,
): Promise<CacheRow | null> {
  const promptVersion = resolvePromptVersion(key);
  const { data, error } = await admin
    .from("translate_gemini_context_cache")
    .select("cache_name, expires_at, token_count")
    .eq("model", key.model)
    .eq("mode", key.mode)
    .eq("target_lang", key.targetLangCode)
    .eq("prompt_version", promptVersion)
    .maybeSingle();
  if (error) {
    console.warn(
      `[gemini-context-cache] select failed: ${error.message}`,
    );
    return null;
  }
  if (!data) return null;
  const expiresAt = parseExpireTime(data.expires_at);
  if (!expiresAt) return null;
  return {
    cacheName: String(data.cache_name ?? "").trim(),
    expiresAt,
    tokenCount:
      typeof data.token_count === "number" ? data.token_count : null,
  };
}

async function upsertCacheRow(
  admin: SupabaseClient,
  key: ContextCacheKey,
  payload: {
    cacheName: string;
    displayName: string;
    tokenCount: number | null;
    expiresAt: Date;
  },
): Promise<void> {
  const promptVersion = resolvePromptVersion(key);
  const { error } = await admin
    .from("translate_gemini_context_cache")
    .upsert(
      {
        model: key.model,
        mode: key.mode,
        target_lang: key.targetLangCode,
        prompt_version: promptVersion,
        cache_name: payload.cacheName,
        display_name: payload.displayName,
        token_count: payload.tokenCount,
        expires_at: payload.expiresAt.toISOString(),
      },
      { onConflict: "model,mode,target_lang,prompt_version" },
    );
  if (error) {
    console.warn(
      `[gemini-context-cache] upsert failed: ${error.message}`,
    );
  }
}

async function deleteCacheRowByName(
  admin: SupabaseClient,
  cacheName: string,
): Promise<void> {
  if (!cacheName) return;
  const { error } = await admin
    .from("translate_gemini_context_cache")
    .delete()
    .eq("cache_name", cacheName);
  if (error) {
    console.warn(
      `[gemini-context-cache] delete failed: ${error.message}`,
    );
  }
}

async function createGoogleCache(
  ai: GoogleGenAI,
  key: ContextCacheKey,
  systemInstruction: string,
): Promise<{
  cacheName: string;
  expiresAt: Date;
  tokenCount: number | null;
  displayName: string;
}> {
  const displayName = buildDisplayName(key);
  const created = await ai.caches.create({
    model: key.model,
    config: {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      ttl: `${CACHE_TTL_SECONDS}s`,
      displayName,
    },
  });
  const cacheName = String(created?.name ?? "").trim();
  if (!cacheName) {
    throw new Error("caches.create returned empty resource name");
  }
  const expiresAt =
    parseExpireTime(created?.expireTime) ??
    new Date(Date.now() + CACHE_TTL_SECONDS * 1000);
  const tokenCount = toOptionalInt(
    created?.usageMetadata?.totalTokenCount,
  );
  return { cacheName, expiresAt, tokenCount, displayName };
}

/**
 * Aktif bir Gemini context cache döndürür; yoksa oluşturur. Aşağıdaki durumların
 * herhangi birinde `null` döner — çağıran taraf inline fallback'e düşer:
 *   - `GEMINI_CONTEXT_CACHE_DISABLE` env'i aktifse,
 *   - Supabase admin yoksa (RLS'li `translate_gemini_context_cache`'e erişim yok),
 *   - Aynı model için process-local cooldown aktifse (`caches.create` yakın zamanda başarısız oldu),
 *   - `caches.create` çağrısı throw ettiyse (desteksiz model, token azlığı, vs.).
 */
export async function getOrCreateContextCache(
  admin: SupabaseClient | null,
  ai: GoogleGenAI,
  key: ContextCacheKey,
): Promise<string | null> {
  if (isContextCacheDisabled()) return null;
  if (!admin) return null;
  if (isModelInCooldown(key.model)) return null;

  const existing = await selectActiveCacheRow(admin, key);
  if (existing && existing.cacheName.length > 0) {
    const expiresAtMs = existing.expiresAt.getTime();
    if (expiresAtMs - Date.now() > REFRESH_SAFETY_WINDOW_MS) {
      return existing.cacheName;
    }
  }

  const systemInstruction = buildStaticInstruction(key);
  let created;
  try {
    created = await createGoogleCache(ai, key, systemInstruction);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `[gemini-context-cache] caches.create failed for model=${key.model} mode=${key.mode} target=${key.targetLangCode}: ${msg}`,
    );
    markModelFailed(key.model);
    return null;
  }

  await upsertCacheRow(admin, key, {
    cacheName: created.cacheName,
    displayName: created.displayName,
    tokenCount: created.tokenCount,
    expiresAt: created.expiresAt,
  });

  return created.cacheName;
}

/**
 * Gemini API 404/NOT_FOUND/FAILED_PRECONDITION döndürdüğünde DB'deki eski cache
 * kaydını sil — sıradaki `getOrCreateContextCache` taze cache oluşturur.
 *
 * `ai.caches.delete` çağrısı YAPMAZ (cache zaten kayıp); yalnızca state temizler.
 */
export async function invalidateContextCache(
  admin: SupabaseClient | null,
  cacheName: string,
): Promise<void> {
  if (!admin) return;
  await deleteCacheRowByName(admin, cacheName);
}

/**
 * Cache-aware çağrıların ortak hata kontrolü: Google API
 * `NOT_FOUND` / `FAILED_PRECONDITION` / 404 döndürdüyse cache kaybolmuş demektir;
 * caller tek sefer inline retry uygulamalıdır.
 */
export function isContextCacheInvalidError(err: unknown): boolean {
  const e = err as {
    status?: number;
    code?: number | string;
    message?: string;
  } | null;
  if (!e) return false;
  const status = typeof e.status === "number" ? e.status : null;
  if (status === 404) return true;
  const codeNum = typeof e.code === "number" ? e.code : null;
  if (codeNum === 404) return true;
  const msg = typeof e.message === "string" ? e.message : "";
  if (/NOT[_\s]FOUND/i.test(msg)) return true;
  if (/FAILED[_\s]PRECONDITION/i.test(msg)) return true;
  if (/cached[\s_]?content/i.test(msg) && /(not\s+found|expired|invalid)/i.test(msg)) {
    return true;
  }
  return false;
}
