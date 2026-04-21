import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { fetchTranslateProfileRow } from "@/lib/settings-service";
import {
  computeMasteryAfterAnswer,
  normalizeLangParam,
  type FlashcardAnswer,
  type PoolSource,
} from "@/lib/training-flashcard";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { isAllowedLanguage } from "@/lib/languages";
import { NextResponse } from "next/server";

type AnswerBody = {
  wordAnalysisId?: string;
  answer?: FlashcardAnswer;
  poolSource?: PoolSource;
  cardSourceLang?: string;
};

async function handleTrainingAnswerOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleTrainingAnswer(request: Request) {
  const cors = getCorsHeaders(request);

  let auth: Awaited<ReturnType<typeof resolveRequestAuth>>;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (isSupabaseEnvError(e)) {
      return NextResponse.json(
        { ok: false, error: "Supabase yapılandırması eksik." },
        { status: 503, headers: cors },
      );
    }
    throw e;
  }

  const { supabase, user } = auth;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Oturum gerekli." },
      { status: 401, headers: cors },
    );
  }

  let body: AnswerBody;
  try {
    body = (await request.json()) as AnswerBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Geçersiz JSON." },
      { status: 400, headers: cors },
    );
  }

  const wordAnalysisId =
    typeof body.wordAnalysisId === "string" ? body.wordAnalysisId.trim() : "";
  const answer = body.answer;
  const poolSource = body.poolSource;
  const cardSourceLang = normalizeLangParam(
    typeof body.cardSourceLang === "string" ? body.cardSourceLang : "",
  );

  if (!wordAnalysisId) {
    return NextResponse.json(
      { ok: false, error: "wordAnalysisId gerekli." },
      { status: 400, headers: cors },
    );
  }
  if (answer !== "known" && answer !== "unknown") {
    return NextResponse.json(
      { ok: false, error: "answer known veya unknown olmalı." },
      { status: 400, headers: cors },
    );
  }
  if (poolSource !== "library" && poolSource !== "global") {
    return NextResponse.json(
      { ok: false, error: "poolSource library veya global olmalı." },
      { status: 400, headers: cors },
    );
  }
  if (!cardSourceLang || !isAllowedLanguage(cardSourceLang)) {
    return NextResponse.json(
      { ok: false, error: "Geçerli cardSourceLang gerekli." },
      { status: 400, headers: cors },
    );
  }

  const { data: profile, error: profileErr } = await fetchTranslateProfileRow(
    supabase,
    user.id,
  );
  if (profileErr || !profile) {
    return NextResponse.json(
      { ok: false, error: "Profil okunamadı." },
      { status: 500, headers: cors },
    );
  }

  const targetLang = normalizeLangParam(profile.preferred_language || "en");
  if (!isAllowedLanguage(targetLang)) {
    return NextResponse.json(
      { ok: false, error: "Profil dil kodu geçersiz." },
      { status: 400, headers: cors },
    );
  }

  const { data: analysis, error: aErr } = await supabase
    .from("translate_word_analyses")
    .select("id, source_lang, target_lang, version")
    .eq("id", wordAnalysisId)
    .maybeSingle();

  if (aErr || !analysis) {
    return NextResponse.json(
      { ok: false, error: "Kelime analizi bulunamadı." },
      { status: 404, headers: cors },
    );
  }

  if (analysis.version !== 0) {
    return NextResponse.json(
      { ok: false, error: "Desteklenmeyen analiz sürümü." },
      { status: 400, headers: cors },
    );
  }
  if (
    normalizeLangParam(String(analysis.source_lang)) !== cardSourceLang ||
    normalizeLangParam(String(analysis.target_lang)) !== targetLang
  ) {
    return NextResponse.json(
      { ok: false, error: "Dil çifti profil ve seçimle uyuşmuyor." },
      { status: 400, headers: cors },
    );
  }

  const { data: tracked, error: tErr } = await supabase
    .from("translate_user_tracked_words")
    .select("id, mastery_score, status")
    .eq("user_id", user.id)
    .eq("word_analysis_id", wordAnalysisId)
    .maybeSingle();

  if (tErr) {
    // log.error("training_answer_tracked", tErr);
    return NextResponse.json(
      { ok: false, error: "Takip kaydı okunamadı." },
      { status: 500, headers: cors },
    );
  }

  const hadTrackedRow = Boolean(tracked);
  const mastery_before = tracked
    ? Number(tracked.mastery_score ?? 0)
    : null;

  if (poolSource === "library" && !hadTrackedRow) {
    return NextResponse.json(
      { ok: false, error: "Kütüphane modunda bu kelime takipte değil." },
      { status: 400, headers: cors },
    );
  }

  const result = computeMasteryAfterAnswer({
    hadTrackedRow,
    mastery_before,
    answer,
  });

  const nowIso = new Date().toISOString();

  if (!hadTrackedRow) {
    const { error: insErr } = await supabase.from("translate_user_tracked_words").insert({
      user_id: user.id,
      word_analysis_id: wordAnalysisId,
      source_lang: cardSourceLang,
      mastery_score: result.mastery_after,
      status: result.status,
      last_reviewed_at: nowIso,
    });

    if (insErr) {
      // log.error("training_answer_insert", insErr);
      return NextResponse.json(
        { ok: false, error: "Takip kaydı oluşturulamadı." },
        { status: 500, headers: cors },
      );
    }
  } else {
    if (!tracked) {
      return NextResponse.json(
        { ok: false, error: "Takip kaydı bulunamadı." },
        { status: 500, headers: cors },
      );
    }
    const { error: upErr } = await supabase
      .from("translate_user_tracked_words")
      .update({
        mastery_score: result.mastery_after,
        status: result.status,
        last_reviewed_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", tracked.id)
      .eq("user_id", user.id);

    if (upErr) {
      // log.error("training_answer_update", upErr);
      return NextResponse.json(
        { ok: false, error: "Takip güncellenemedi." },
        { status: 500, headers: cors },
      );
    }
  }

  // log.info("training_answer_ok", { wordAnalysisId, answer, poolSource });

  return NextResponse.json(
    {
      ok: true,
      data: {
        word_analysis_id: wordAnalysisId,
        was_tracked: hadTrackedRow,
        answer,
        mastery_before: result.mastery_before,
        mastery_after: result.mastery_after,
        status: result.status,
      },
    },
    { headers: cors },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/training/flashcard/answer",
  handleTrainingAnswerOptions,
);
export const POST = withApiAccessLog(
  "/api/training/flashcard/answer",
  handleTrainingAnswer,
);
