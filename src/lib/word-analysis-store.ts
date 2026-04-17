import { franc } from "franc";
import { iso6393To1 } from "iso-639-3/iso6393-to-1";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { LearnerAnalysisJson } from "@/lib/learner-analysis";

const TERM_MAX_LEN = 128;

/** Trim, NFKC, lowercase (ASCII); kelime anahtarı için. */
export function normalizeTerm(raw: string): string {
  return raw.normalize("NFKC").trim().toLowerCase();
}

/** Önbellek okuması için: tek token, makul uzunluk. */
export function isLikelySingleWordForCache(text: string): boolean {
  const t = text.normalize("NFKC").trim();
  if (t.length === 0 || t.length > TERM_MAX_LEN) return false;
  if (/\s/.test(t)) return false;
  return true;
}

/** franc çıktısı + ISO 639-1 eşlemesi (log / teşhis için tek kaynak). */
export type SourceLangDetectionDebug = {
  franc6393: string;
  iso6391: string | null;
};

export function getSourceLangDetectionDebug(text: string): SourceLangDetectionDebug {
  const franc6393 = franc(text, { minLength: 1 });
  if (franc6393 === "und") {
    return { franc6393, iso6391: null };
  }
  const one = iso6393To1[franc6393];
  if (!one || one.length < 2) {
    return { franc6393, iso6391: null };
  }
  return { franc6393, iso6391: one.toLowerCase().slice(0, 2) };
}

/** franc (ISO 639-3) → ISO 639-1; yoksa null. */
export function detectSourceLangIso6391(text: string): string | null {
  return getSourceLangDetectionDebug(text).iso6391;
}

export function normalizeSourceLangCode(iso: string): string {
  const s = iso.trim().toLowerCase();
  if (s.length <= 2) return s.slice(0, 2);
  const head = s.split("-")[0]?.trim() ?? s;
  return head.slice(0, 2);
}

/**
 * Ayarlarda sabit kaynak dil varken sınıflandırıcı çıktısını bu dile kilitlemek güvenli mi.
 * Kiril / Arapça / CJK vb. metinde kullanıcı tercihini zorlamayın.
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
 * Tek kelime + yalnızca temel Latin ASCII (a–z, tire, kesme).
 * franc bu durumda neredeyse güvenilmez: "bank"→rn, "catch"→vie, "get"→nl vb.
 * Kaynak dil için sınıflandırıcı (model) kullanılır.
 */
function isAsciiOnlySingleLatinToken(original: string): boolean {
  const t = original.normalize("NFKC").trim();
  if (!isLikelySingleWordForCache(t)) return false;
  return /^[a-zA-Z'-]+$/u.test(t);
}

/**
 * DB / API kaynak dili: uzun metinde veya aksanlı tek kelimede önce franc; yoksa model.
 * ASCII tek kelimede franc kullanılmaz (rastgele ISO 639-1).
 * Profilde sabit kaynak dil varken model bu dil ile uyumluysa franc farklı bir koda yazmasın.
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

  const detected = detectSourceLangIso6391(original);
  if (pref && pref === model && detected !== null && detected !== model) {
    return model;
  }
  return detected ?? model;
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
 * Aynı term + target_lang için yalnızca tek bir v0 satırı varsa döndürür.
 * Dedektör ISO üretemediğinde veya yanlış source_lang ile anahtar kaçırdığında önbellek yedek yolu.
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

/** Aynı term + dil çifti için mevcut satırlardan görüntülenme sayısı (tüm version’larda aynı olmalı). */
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
 * Aynı term + kaynak dil + hedef dil için tüm version satırlarında view_count +1.
 * Sunucu yalnızca service role ile RPC çağırır.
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
