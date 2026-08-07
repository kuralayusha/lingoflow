import { createHash } from "node:crypto";

type CacheEntry = {
  wav: Buffer;
  mime: string;
  expiresAt: number;
};

const MAX_ENTRIES = 64;
const TTL_MS = 15 * 60 * 1000;

const cache = new Map<string, CacheEntry>();
/** In-flight dedupe: same key shares one Gemini call. */
const inflight = new Map<string, Promise<{ wav: Buffer; mime: string }>>();

export function ttsCacheKey(text: string, lang: string, voice: string): string {
  return createHash("sha256")
    .update(`${lang}\0${voice}\0${text}`, "utf8")
    .digest("hex");
}

function pruneExpired(): void {
  const now = Date.now();
  for (const [k, v] of cache) {
    if (v.expiresAt <= now) cache.delete(k);
  }
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function getCachedTts(
  key: string,
): { wav: Buffer; mime: string } | null {
  pruneExpired();
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  // Refresh insertion order (simple LRU via re-set).
  cache.delete(key);
  cache.set(key, hit);
  return { wav: hit.wav, mime: hit.mime };
}

export function setCachedTts(key: string, wav: Buffer, mime: string): void {
  pruneExpired();
  cache.set(key, { wav, mime, expiresAt: Date.now() + TTL_MS });
  pruneExpired();
}

export function getOrCreateInflight(
  key: string,
  factory: () => Promise<{ wav: Buffer; mime: string }>,
): Promise<{ wav: Buffer; mime: string }> {
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = factory().finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, p);
  return p;
}
