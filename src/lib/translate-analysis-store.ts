import { createHash } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

export function normalizeForFingerprint(text: string): string {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function contentFingerprint(original: string, targetLang: string): string {
  const norm = normalizeForFingerprint(original);
  const tl = targetLang.trim().toLowerCase().slice(0, 8);
  return createHash("sha256").update(`${tl}\n${norm}`, "utf8").digest("hex");
}

export type CachedAnalysisHit =
  | {
      kind: "paragraph";
      id: string;
      sourceLang: string;
      isPrivate: boolean;
      aiPayload: unknown;
    }
  | {
      kind: "sentence";
      id: string;
      sourceLang: string;
      isPrivate: boolean;
      aiPayload: unknown;
    }
  | {
      kind: "phrase";
      id: string;
      sourceLang: string;
      isPrivate: boolean;
      aiPayload: unknown;
    }
  | {
      kind: "word";
      id: string;
      sourceLang: string;
      isPrivate: boolean;
      aiPayload: unknown;
    };

export async function findCachedAnalysisByFingerprint(
  admin: SupabaseClient,
  userId: string,
  fingerprint: string,
  targetLang: string,
): Promise<CachedAnalysisHit | null> {
  const tl = targetLang.trim().toLowerCase().slice(0, 8);
  const [p, s, ph, w] = await Promise.all([
    admin
      .from("translate_paragraph_analyses")
      .select("id, source_lang, is_private, ai_payload, created_at")
      .eq("user_id", userId)
      .eq("content_fingerprint", fingerprint)
      .eq("target_lang", tl)
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("translate_sentence_analyses")
      .select("id, source_lang, is_private, ai_payload, created_at")
      .eq("user_id", userId)
      .eq("content_fingerprint", fingerprint)
      .eq("target_lang", tl)
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("translate_phrase_analyses")
      .select("id, source_lang, is_private, ai_payload, created_at")
      .eq("user_id", userId)
      .eq("content_fingerprint", fingerprint)
      .eq("target_lang", tl)
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("translate_dictionary_entries")
      .select("id, source_lang, is_private, ai_payload, created_at")
      .eq("user_id", userId)
      .eq("content_fingerprint", fingerprint)
      .eq("target_lang", tl)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  type Row = {
    id: string;
    source_lang: string;
    is_private: boolean;
    ai_payload: unknown;
    created_at: string;
  };

  const candidates: CachedAnalysisHit[] = [];
  const rowsP = (p.data ?? []) as Row[];
  const pr = rowsP[0];
  if (pr) {
    candidates.push({
      kind: "paragraph",
      id: pr.id,
      sourceLang: String(pr.source_lang ?? ""),
      isPrivate: Boolean(pr.is_private),
      aiPayload: pr.ai_payload,
    });
  }
  const rowsS = (s.data ?? []) as Row[];
  const sr = rowsS[0];
  if (sr) {
    candidates.push({
      kind: "sentence",
      id: sr.id,
      sourceLang: String(sr.source_lang ?? ""),
      isPrivate: Boolean(sr.is_private),
      aiPayload: sr.ai_payload,
    });
  }
  const rowsPh = (ph.data ?? []) as Row[];
  const phr = rowsPh[0];
  if (phr) {
    candidates.push({
      kind: "phrase",
      id: phr.id,
      sourceLang: String(phr.source_lang ?? ""),
      isPrivate: Boolean(phr.is_private),
      aiPayload: phr.ai_payload,
    });
  }
  const rowsW = (w.data ?? []) as Row[];
  const wr = rowsW[0];
  if (wr) {
    candidates.push({
      kind: "word",
      id: wr.id,
      sourceLang: String(wr.source_lang ?? ""),
      isPrivate: Boolean(wr.is_private),
      aiPayload: wr.ai_payload,
    });
  }
  if (candidates.length === 0) return null;
  const scored = candidates.map((c) => {
    const row =
      c.kind === "paragraph"
        ? rowsP.find((x) => x.id === c.id)
        : c.kind === "sentence"
          ? rowsS.find((x) => x.id === c.id)
          : c.kind === "phrase"
            ? rowsPh.find((x) => x.id === c.id)
            : rowsW.find((x) => x.id === c.id);
    const ts = row?.created_at ? new Date(row.created_at).getTime() : 0;
    return { c, ts };
  });
  scored.sort((a, b) => b.ts - a.ts);
  return scored[0]?.c ?? null;
}

export async function insertParagraphAnalysis(
  admin: SupabaseClient,
  row: {
    userId: string;
    sourceLang: string;
    targetLang: string;
    originalText: string;
    fingerprint: string;
    isPrivate: boolean;
    aiPayload: unknown;
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { data, error } = await admin
    .from("translate_paragraph_analyses")
    .insert({
      user_id: row.userId,
      source_lang: row.sourceLang,
      target_lang: row.targetLang,
      original_text: row.originalText,
      content_fingerprint: row.fingerprint,
      is_private: row.isPrivate,
      ai_payload: row.aiPayload as Record<string, unknown>,
    })
    .select("id")
    .single();
  if (error || !data?.id) return { ok: false, error: error?.message ?? "insert failed" };
  return { ok: true, id: data.id as string };
}

export async function insertSentenceAnalysis(
  admin: SupabaseClient,
  row: {
    userId: string;
    sourceLang: string;
    targetLang: string;
    originalText: string;
    fingerprint: string;
    isPrivate: boolean;
    aiPayload: unknown;
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { data, error } = await admin
    .from("translate_sentence_analyses")
    .insert({
      user_id: row.userId,
      source_lang: row.sourceLang,
      target_lang: row.targetLang,
      original_text: row.originalText,
      content_fingerprint: row.fingerprint,
      is_private: row.isPrivate,
      ai_payload: row.aiPayload as Record<string, unknown>,
    })
    .select("id")
    .single();
  if (error || !data?.id) return { ok: false, error: error?.message ?? "insert failed" };
  return { ok: true, id: data.id as string };
}

export async function insertPhraseAnalysis(
  admin: SupabaseClient,
  row: {
    userId: string;
    sourceLang: string;
    targetLang: string;
    originalText: string;
    fingerprint: string;
    isPrivate: boolean;
    aiPayload: unknown;
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { data, error } = await admin
    .from("translate_phrase_analyses")
    .insert({
      user_id: row.userId,
      source_lang: row.sourceLang,
      target_lang: row.targetLang,
      original_text: row.originalText,
      content_fingerprint: row.fingerprint,
      is_private: row.isPrivate,
      ai_payload: row.aiPayload as Record<string, unknown>,
    })
    .select("id")
    .single();
  if (error || !data?.id) return { ok: false, error: error?.message ?? "insert failed" };
  return { ok: true, id: data.id as string };
}

export async function insertDictionaryEntry(
  admin: SupabaseClient,
  row: {
    userId: string;
    sourceLang: string;
    targetLang: string;
    originalText: string;
    fingerprint: string;
    isPrivate: boolean;
    aiPayload: unknown;
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { data, error } = await admin
    .from("translate_dictionary_entries")
    .insert({
      user_id: row.userId,
      source_lang: row.sourceLang,
      target_lang: row.targetLang,
      original_text: row.originalText,
      content_fingerprint: row.fingerprint,
      is_private: row.isPrivate,
      ai_payload: row.aiPayload as Record<string, unknown>,
    })
    .select("id")
    .single();
  if (error || !data?.id) return { ok: false, error: error?.message ?? "insert failed" };
  return { ok: true, id: data.id as string };
}

export async function incrementSourceLangUsage(
  admin: SupabaseClient,
  userId: string,
  sourceLang: string,
): Promise<void> {
  const sl = sourceLang.trim().toLowerCase().slice(0, 8);
  if (sl.length < 2) return;
  const { error } = await admin.rpc("increment_translate_source_lang_usage", {
    p_user_id: userId,
    p_lang: sl,
  });
  if (error) {
    void error;
    // console.warn("increment_translate_source_lang_usage failed", error.message);
  }
}
