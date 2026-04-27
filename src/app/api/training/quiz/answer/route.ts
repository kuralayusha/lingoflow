import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { fetchTranslateProfileRow } from "@/lib/settings-service";
import {
  computeMasteryAfterAnswer,
  normalizeLangParam,
} from "@/lib/training-quiz";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { isAllowedLanguage } from "@/lib/languages";
import { NextResponse } from "next/server";
import type { PoolSource } from "@/lib/training-flashcard";

type AnswerBody = {
  questionId?: string;
  selectedAnswer?: string;
  responseTimeMs?: number;
  sessionId?: string;
  poolSource?: PoolSource;
  cardSourceLang?: string;
};

async function handleQuizAnswerOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

async function handleQuizAnswer(request: Request) {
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

  const questionId =
    typeof body.questionId === "string" ? body.questionId.trim() : "";
  const selectedAnswer =
    typeof body.selectedAnswer === "string" ? body.selectedAnswer.trim() : "";
  const sessionId =
    typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  const poolSource = body.poolSource;
  const cardSourceLang = normalizeLangParam(
    typeof body.cardSourceLang === "string" ? body.cardSourceLang : "",
  );
  const responseTimeMs =
    typeof body.responseTimeMs === "number"
      ? Math.round(body.responseTimeMs)
      : null;

  if (!questionId) {
    return NextResponse.json(
      { ok: false, error: "questionId gerekli." },
      { status: 400, headers: cors },
    );
  }
  if (!selectedAnswer) {
    return NextResponse.json(
      { ok: false, error: "selectedAnswer gerekli." },
      { status: 400, headers: cors },
    );
  }
  if (!sessionId) {
    return NextResponse.json(
      { ok: false, error: "sessionId gerekli." },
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

  // Fetch the question to get correct_answer and word_analysis_id
  const { data: question, error: qErr } = await supabase
    .from("translate_quiz_questions")
    .select("id, correct_answer, word_analysis_id, source_lang, target_lang")
    .eq("id", questionId)
    .maybeSingle();

  if (qErr || !question) {
    return NextResponse.json(
      { ok: false, error: "Soru bulunamadı." },
      { status: 404, headers: cors },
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

  const correctAnswer = String(question.correct_answer);
  const isCorrect =
    selectedAnswer.toLowerCase() === correctAnswer.toLowerCase();
  const wordAnalysisId = String(question.word_analysis_id);

  // Record the attempt
  const { error: attemptErr } = await supabase
    .from("translate_quiz_attempts")
    .insert({
      user_id: user.id,
      question_id: questionId,
      selected_answer: selectedAnswer,
      is_correct: isCorrect,
      response_time_ms: responseTimeMs,
      session_id: sessionId,
    });

  if (attemptErr) {
    return NextResponse.json(
      { ok: false, error: "Deneme kaydedilemedi." },
      { status: 500, headers: cors },
    );
  }

  // Update mastery
  const { data: tracked, error: tErr } = await supabase
    .from("translate_user_tracked_words")
    .select("id, mastery_score, status")
    .eq("user_id", user.id)
    .eq("word_analysis_id", wordAnalysisId)
    .maybeSingle();

  if (tErr) {
    return NextResponse.json(
      { ok: false, error: "Takip kaydı okunamadı." },
      { status: 500, headers: cors },
    );
  }

  const hadTrackedRow = Boolean(tracked);
  const mastery_before = tracked ? Number(tracked.mastery_score ?? 0) : null;

  if (poolSource === "library" && !hadTrackedRow) {
    return NextResponse.json(
      { ok: false, error: "Kütüphane modunda bu kelime takipte değil." },
      { status: 400, headers: cors },
    );
  }

  const flashcardAnswer = isCorrect ? "known" : "unknown";
  const result = computeMasteryAfterAnswer({
    hadTrackedRow,
    mastery_before,
    answer: flashcardAnswer,
  });

  const nowIso = new Date().toISOString();

  if (!hadTrackedRow) {
    const { error: insErr } = await supabase
      .from("translate_user_tracked_words")
      .insert({
        user_id: user.id,
        word_analysis_id: wordAnalysisId,
        source_lang: cardSourceLang,
        mastery_score: result.mastery_after,
        status: result.status,
        last_reviewed_at: nowIso,
      });

    if (insErr) {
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
      return NextResponse.json(
        { ok: false, error: "Takip güncellenemedi." },
        { status: 500, headers: cors },
      );
    }
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        question_id: questionId,
        word_analysis_id: wordAnalysisId,
        was_tracked: hadTrackedRow,
        is_correct: isCorrect,
        correct_answer: correctAnswer,
        selected_answer: selectedAnswer,
        mastery_before: result.mastery_before,
        mastery_after: result.mastery_after,
        status: result.status,
      },
    },
    { headers: cors },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/training/quiz/answer",
  handleQuizAnswerOptions,
);
export const POST = withApiAccessLog(
  "/api/training/quiz/answer",
  handleQuizAnswer,
);
