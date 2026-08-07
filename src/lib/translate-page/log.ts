const PREFIX = "[page_translate]";

/** Max individual HIT lines before summarizing (avoids console spam). */
const MAX_HIT_DETAIL_LINES = 5;
/** Max individual MISS lines. */
const MAX_MISS_DETAIL_LINES = 8;

function shortHash(hash: string): string {
  return hash.length > 12 ? `${hash.slice(0, 12)}…` : hash;
}

function shortText(text: string, max = 40): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export type PageTranslateCacheSegmentPreview = {
  segmentHash: string;
  text: string;
};

/** Table missing, admin client absent, or lookup threw — Gemini fallback. */
export function logPageTranslateCacheUnavailable(reason?: string): void {
  const suffix = reason ? ` (${reason})` : "";
  console.info(
    `${PREFIX} cache unavailable — falling back to Gemini${suffix}`,
  );
  console.info(
    JSON.stringify({
      event: "page_translate_cache",
      status: "unavailable",
      ...(reason ? { reason } : {}),
    }),
  );
}

/**
 * Lookup finished successfully. Always emits a summary + structured JSON;
 * detail lines only when counts are small enough to stay readable.
 */
export function logPageTranslateCacheLookup(args: {
  hits: number;
  misses: number;
  total: number;
  targetLang: string;
  hitPreviews?: readonly PageTranslateCacheSegmentPreview[];
  missPreviews?: readonly PageTranslateCacheSegmentPreview[];
}): void {
  const { hits, misses, total, targetLang } = args;

  console.info(
    `${PREFIX} cache hits=${hits} misses=${misses} total=${total} target_lang=${targetLang}`,
  );
  console.info(
    JSON.stringify({
      event: "page_translate_cache",
      hits,
      misses,
      total,
      target_lang: targetLang,
    }),
  );

  if (misses === 0) {
    console.info(`${PREFIX} cache FULL_HIT — Gemini skipped`);
  } else {
    console.info(
      `${PREFIX} cache partial — calling Gemini for ${misses} sentences`,
    );
  }

  const hitPreviews = args.hitPreviews ?? [];
  if (hits > 0 && hits <= MAX_HIT_DETAIL_LINES && hitPreviews.length > 0) {
    for (const p of hitPreviews) {
      console.info(
        `${PREFIX} cache HIT segment_hash=${shortHash(p.segmentHash)} "${shortText(p.text)}"`,
      );
    }
  }

  const missPreviews = args.missPreviews ?? [];
  if (misses > 0 && missPreviews.length > 0) {
    const shown = missPreviews.slice(0, MAX_MISS_DETAIL_LINES);
    for (const p of shown) {
      console.info(
        `${PREFIX} cache MISS segment_hash=${shortHash(p.segmentHash)} "${shortText(p.text)}"`,
      );
    }
    if (misses > MAX_MISS_DETAIL_LINES) {
      console.info(
        `${PREFIX} cache MISS …and ${misses - MAX_MISS_DETAIL_LINES} more`,
      );
    }
  }
}
