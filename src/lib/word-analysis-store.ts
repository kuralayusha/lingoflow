import type { SupabaseClient } from "@supabase/supabase-js";

import type { LearnerAnalysisJson } from "@/lib/learner-analysis";

const TERM_MAX_LEN = 128;

/** Trim, NFKC, lowercase (ASCII); for the word key. */
export function normalizeTerm(raw: string): string {
  return raw.normalize("NFKC").trim().toLowerCase();
}

/** For cache reads: a single token of reasonable length. */
export function isLikelySingleWordForCache(text: string): boolean {
  const t = text.normalize("NFKC").trim();
  if (t.length === 0 || t.length > TERM_MAX_LEN) return false;
  if (/\s/.test(t)) return false;
  return true;
}

export function normalizeSourceLangCode(iso: string): string {
  const s = iso.trim().toLowerCase();
  if (s.length <= 2) return s.slice(0, 2);
  const head = s.split("-")[0]?.trim() ?? s;
  return head.slice(0, 2);
}

/**
 * Whether it is safe to lock the classifier output to the fixed source language from settings.
 * Do not force the preference on Cyrillic / Arabic / CJK and similar text.
 */
export function selectionAllowsProfileSourceLock(text: string): boolean {
  const t = text.normalize("NFKC").trim();
  if (t.length === 0) return false;
  if (/[\u0370-\u03FF]/.test(t)) return false;
  if (/[\u0400-\u04FF]/.test(t)) return false;
  if (/[\u0590-\u05FF]/.test(t)) return false;
  if (/[\u0600-\u06FF]/.test(t)) return false;
  if (/[\u0900-\u097F]/.test(t)) return false;
  if (/[\u0E00-\u0E7F]/.test(t)) return false;
  if (/[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(t)) return false;
  if (/[ăĂâÂđĐêÊôÔơƠưƯ]/.test(t)) return false;
  return true;
}

/**
 * Single word using only basic Latin ASCII (a–z, hyphen, apostrophe).
 * The classifier (Gemini) is used for this shape; there is no extra disambiguating signal.
 */
function isAsciiOnlySingleLatinToken(original: string): boolean {
  const t = original.normalize("NFKC").trim();
  if (!isLikelySingleWordForCache(t)) return false;
  return /^[a-zA-Z'-]+$/u.test(t);
}

/**
 * DB / API source language: only the `source_lang` output of the unified Gemini
 * response (+ profile source lock in the route). No franc or other n-gram detector.
 */
export function resolveSourceLangForStorage(
  original: string,
  modelSourceLanguage: string,
  options?: { preferredSource?: string | null },
): string {
  const model = normalizeSourceLangCode(modelSourceLanguage);
  const prefRaw = options?.preferredSource?.trim() ?? "";
  const pref =
    prefRaw.length >= 2 ? normalizeSourceLangCode(prefRaw) : "";

  if (isAsciiOnlySingleLatinToken(original)) {
    return model;
  }

  if (!model || model.length < 2) {
    return pref.length >= 2 ? pref : "en";
  }

  return model;
}

export type WordAnalysisV0Row = {
  id: string;
  sourceLang: string;
  meaningJson: LearnerAnalysisJson;
};

export async function getWordAnalysisV0Row(
  admin: SupabaseClient,
  term: string,
  sourceLang: string,
  targetLang: string,
): Promise<WordAnalysisV0Row | null> {
  const sl = normalizeSourceLangCode(sourceLang);
  const tl = normalizeSourceLangCode(targetLang);
  const { data, error } = await admin
    .from("translate_word_analyses")
    .select("id, source_lang, meaning_json")
    .eq("term", term)
    .eq("source_lang", sl)
    .eq("target_lang", tl)
    .eq("version", 0)
    .maybeSingle();

  if (error || !data?.id || !data.meaning_json) return null;
  const j = data.meaning_json as unknown;
  if (typeof j !== "object" || j === null) return null;
  return {
    id: data.id as string,
    sourceLang: String(data.source_lang ?? sl),
    meaningJson: j as LearnerAnalysisJson,
  };
}

/**
 * Returns the row only if there is exactly one v0 row for term + target_lang.
 * Cache fallback when the detector yields no ISO code or a wrong source_lang misses the key.
 */
export async function getWordAnalysisV0RowIfUniqueForTermAndTarget(
  admin: SupabaseClient,
  term: string,
  targetLang: string,
): Promise<WordAnalysisV0Row | null> {
  const tl = normalizeSourceLangCode(targetLang);
  const { data, error } = await admin
    .from("translate_word_analyses")
    .select("id, source_lang, meaning_json")
    .eq("term", term)
    .eq("target_lang", tl)
    .eq("version", 0);

  if (error || !data || data.length !== 1) return null;
  const row = data[0];
  if (!row?.id || !row.meaning_json) return null;
  const j = row.meaning_json as unknown;
  if (typeof j !== "object" || j === null) return null;
  return {
    id: row.id as string,
    sourceLang: String(row.source_lang ?? ""),
    meaningJson: j as LearnerAnalysisJson,
  };
}

export async function fetchCachedWordAnalysisV0(
  admin: SupabaseClient,
  term: string,
  sourceLang: string,
  targetLang: string,
): Promise<LearnerAnalysisJson | null> {
  const row = await getWordAnalysisV0Row(admin, term, sourceLang, targetLang);
  return row?.meaningJson ?? null;
}

export async function hasWordAnalysisV0(
  admin: SupabaseClient,
  term: string,
  sourceLang: string,
  targetLang: string,
): Promise<boolean> {
  const sl = normalizeSourceLangCode(sourceLang);
  const tl = normalizeSourceLangCode(targetLang);
  const { count, error } = await admin
    .from("translate_word_analyses")
    .select("*", { count: "exact", head: true })
    .eq("term", term)
    .eq("source_lang", sl)
    .eq("target_lang", tl)
    .eq("version", 0);

  if (error) return false;
  return (count ?? 0) > 0;
}

/** View count from existing rows for the same term + language pair (same across versions). */
export async function getViewCountForTermTriple(
  admin: SupabaseClient,
  term: string,
  sourceLang: string,
  targetLang: string,
): Promise<number> {
  const sl = normalizeSourceLangCode(sourceLang);
  const tl = normalizeSourceLangCode(targetLang);
  const { data, error } = await admin
    .from("translate_word_analyses")
    .select("view_count")
    .eq("term", term)
    .eq("source_lang", sl)
    .eq("target_lang", tl)
    .limit(1)
    .maybeSingle();

  if (error || data?.view_count === undefined || data.view_count === null) {
    return 0;
  }
  return Number(data.view_count);
}

/**
 * view_count +1 on every version row for the same term + source + target language.
 * The server calls the RPC with the service role only.
 */
export async function incrementWordAnalysisViewCount(
  admin: SupabaseClient,
  term: string,
  sourceLang: string,
  targetLang: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sl = normalizeSourceLangCode(sourceLang);
  const tl = normalizeSourceLangCode(targetLang);
  const { error } = await admin.rpc("increment_translate_word_analyses_view_count", {
    p_term: term,
    p_source_lang: sl,
    p_target_lang: tl,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function getMaxVersion(
  admin: SupabaseClient,
  term: string,
  sourceLang: string,
  targetLang: string,
): Promise<number> {
  const sl = normalizeSourceLangCode(sourceLang);
  const tl = normalizeSourceLangCode(targetLang);
  const { data, error } = await admin
    .from("translate_word_analyses")
    .select("version")
    .eq("term", term)
    .eq("source_lang", sl)
    .eq("target_lang", tl)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || data?.version === undefined || data.version === null) {
    return -1;
  }
  return data.version;
}

export async function insertWordAnalysisRow(
  admin: SupabaseClient,
  row: {
    term: string;
    sourceLang: string;
    targetLang: string;
    meaningJson: LearnerAnalysisJson;
    version: number;
    isPremium: boolean;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sl = normalizeSourceLangCode(row.sourceLang);
  const tl = normalizeSourceLangCode(row.targetLang);
  const viewCount = await getViewCountForTermTriple(
    admin,
    row.term,
    sl,
    tl,
  );
  const { error } = await admin.from("translate_word_analyses").insert({
    term: row.term,
    source_lang: sl,
    target_lang: tl,
    meaning_json: row.meaningJson as unknown as Record<string, unknown>,
    version: row.version,
    is_premium_analysis: row.isPremium,
    view_count: viewCount,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: true };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
