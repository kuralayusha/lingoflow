import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeSourceLangCode } from "@/lib/word-analysis-store";

/**
 * Links a user to a word (only translate_word_analyses v0 ids).
 * If the pair already exists no row is added (no duplicates).
 */
export async function ensureUserTracksWordAnalysis(
  admin: SupabaseClient,
  userId: string,
  wordAnalysisId: string,
  sourceLang: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const sl = normalizeSourceLangCode(sourceLang);
  const { error } = await admin.from("translate_user_tracked_words").insert({
    user_id: userId,
    word_analysis_id: wordAnalysisId,
    source_lang: sl,
    mastery_score: 0,
    status: "learning",
    last_reviewed_at: null,
  });

  if (error?.code === "23505") {
    return { ok: true };
  }
  if (error) {
    return { ok: false, message: error.message };
  }
  return { ok: true };
}

/** The user's library row id for this word analysis (null if none). */
export async function getTrackedEntryIdForWordAnalysis(
  admin: SupabaseClient,
  userId: string,
  wordAnalysisId: string,
): Promise<string | null> {
  const { data, error } = await admin
    .from("translate_user_tracked_words")
    .select("id")
    .eq("user_id", userId)
    .eq("word_analysis_id", wordAnalysisId)
    .maybeSingle();

  if (error || !data?.id) return null;
  return String(data.id);
}
