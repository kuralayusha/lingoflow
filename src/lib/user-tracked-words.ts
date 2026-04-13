import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeSourceLangCode } from "@/lib/word-analysis-store";

/**
 * Kullanıcıyı kelimeye bağlar (yalnızca translate_word_analyses v0 id’si).
 * Aynı çift varsa satır eklenmez (duplicate yok).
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
