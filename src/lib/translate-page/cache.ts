import { createHash } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeForFingerprint } from "@/lib/translate-analysis-store";

/** SHA-256 of normalized sentence text only (target lang is a separate column). */
export function pageSegmentHash(sourceText: string): string {
  const norm = normalizeForFingerprint(sourceText);
  return createHash("sha256").update(norm, "utf8").digest("hex");
}

/** origin + pathname; strips hash and query (tracking params). */
export function normalizePageUrlForHash(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return `${u.origin}${u.pathname}`.replace(/\/+$/, "") || u.origin;
  } catch {
    return null;
  }
}

export function pageUrlHash(rawUrl: string): string | null {
  const norm = normalizePageUrlForHash(rawUrl);
  if (!norm) return null;
  return createHash("sha256").update(norm, "utf8").digest("hex");
}

export type PageSegmentCacheRow = {
  segment_hash: string;
  translation: string;
  source_text: string;
  source_lang: string | null;
};

/**
 * Batch lookup by segment_hash + target_lang.
 * Returns a map: segment_hash → translation.
 */
export async function lookupPageSegmentTranslations(
  admin: SupabaseClient,
  segmentHashes: string[],
  targetLang: string,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(segmentHashes.filter((h) => h.length === 64))];
  if (unique.length === 0) return out;

  const tl = targetLang.trim().toLowerCase().slice(0, 8);
  const { data, error } = await admin
    .from("translate_page_segments")
    .select("segment_hash, translation")
    .eq("target_lang", tl)
    .in("segment_hash", unique);

  // Throw so callers can log "cache unavailable" vs genuine all-miss.
  if (error) {
    throw new Error(
      error.message || error.code || "translate_page_segments lookup failed",
    );
  }
  if (!data) return out;

  for (const row of data as { segment_hash: string; translation: string }[]) {
    if (
      typeof row.segment_hash === "string" &&
      typeof row.translation === "string" &&
      row.translation.trim()
    ) {
      out.set(row.segment_hash, row.translation.trim());
    }
  }
  return out;
}

export type PageSegmentUpsertInput = {
  segmentHash: string;
  sourceText: string;
  translation: string;
  targetLang: string;
  sourceLang?: string | null;
  pageUrlHash?: string | null;
};

/** Best-effort upsert; ignores failures so translation response is never blocked. */
export async function upsertPageSegmentTranslations(
  admin: SupabaseClient,
  rows: PageSegmentUpsertInput[],
): Promise<void> {
  if (rows.length === 0) return;

  const payload = rows.map((r) => ({
    segment_hash: r.segmentHash,
    target_lang: r.targetLang.trim().toLowerCase().slice(0, 8),
    source_text: r.sourceText.slice(0, 800),
    translation: r.translation.slice(0, 2000),
    source_lang: r.sourceLang
      ? r.sourceLang.trim().toLowerCase().slice(0, 8)
      : null,
    page_url_hash: r.pageUrlHash ?? null,
    updated_at: new Date().toISOString(),
  }));

  await admin.from("translate_page_segments").upsert(payload, {
    onConflict: "segment_hash,target_lang",
    ignoreDuplicates: false,
  });
}
