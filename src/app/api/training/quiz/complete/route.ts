import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { fetchTranslateProfileRow } from "@/lib/settings-service";
import { normalizeLangParam } from "@/lib/training-quiz";
import type { QuizSessionSummaryItem } from "@/lib/training-quiz";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { isAllowedLanguage } from "@/lib/languages";
import { NextResponse } from "next/server";
import type { PoolSource } from "@/lib/training-flashcard";

type CompleteBody = {
  poolSource?: PoolSource;
  cardSourceLang?: string;
  sessionId?: string;
  summary?: unknown;
  wordsToAdd?: unknown;
};

function isSummaryItem(x: unknown): x is QuizSessionSummaryItem {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.word_analysis_id === "string" &&
    typeof o.question_id === "string" &&
    typeof o.was_tracked === "boolean" &&
    typeof o.is_correct === "boolean" &&
    typeof o.selected_answer === "string" &&
    typeof o.correct_answer === "string" &&
    (o.mastery_before === null || typeof o.mastery_before === "number") &&
    (o.mastery_after === null || typeof o.mastery_after === "number")
  );
}

async function handleQuizCompleteOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleQuizComplete(request: Request) {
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

  let body: CompleteBody;
  try {
    body = (await request.json()) as CompleteBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Geçersiz JSON." },
      { status: 400, headers: cors },
    );
  }

  const poolSource = body.poolSource;
  const cardSourceLang = normalizeLangParam(
    typeof body.cardSourceLang === "string" ? body.cardSourceLang : "",
  );
  const sessionId =
    typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  const rawSummary = body.summary;
  const rawWordsToAdd = body.wordsToAdd;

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
  if (!sessionId) {
    return NextResponse.json(
      { ok: false, error: "sessionId gerekli." },
      { status: 400, headers: cors },
    );
  }
  if (!Array.isArray(rawSummary)) {
    return NextResponse.json(
      { ok: false, error: "summary bir dizi olmalı." },
      { status: 400, headers: cors },
    );
  }

  const summary: QuizSessionSummaryItem[] = [];
  for (const item of rawSummary) {
    if (!isSummaryItem(item)) {
      return NextResponse.json(
        { ok: false, error: "summary öğeleri geçersiz." },
        { status: 400, headers: cors },
      );
    }
    summary.push(item);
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

  // Record training session
  const { error: insErr } = await supabase.from("translate_training_sessions").insert({
    user_id: user.id,
    activity_type: "fill_blank",
    pool_source: poolSource,
    card_source_lang: cardSourceLang,
    target_lang: targetLang,
    summary_json: summary,
  });

  if (insErr) {
    return NextResponse.json(
      { ok: false, error: "Etkinlik kaydedilemedi." },
      { status: 500, headers: cors },
    );
  }

  // Award rank point
  const { error: rankErr } = await supabase.rpc("increment_translate_rank_points", {
    p_delta: 1,
  });

  if (rankErr) {
    return NextResponse.json(
      { ok: false, error: "Puan güncellenemedi." },
      { status: 500, headers: cors },
    );
  }

  // Global mode: add selected incorrect words to library
  let wordsAdded = 0;
  if (poolSource === "global" && Array.isArray(rawWordsToAdd) && rawWordsToAdd.length > 0) {
    const wordAnalysisIds = rawWordsToAdd.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0,
    );

    const nowIso = new Date().toISOString();
    for (const waId of wordAnalysisIds) {
      const { data: existing } = await supabase
        .from("translate_user_tracked_words")
        .select("id")
        .eq("user_id", user.id)
        .eq("word_analysis_id", waId)
        .maybeSingle();

      if (existing) continue;

      const { error: addErr } = await supabase
        .from("translate_user_tracked_words")
        .insert({
          user_id: user.id,
          word_analysis_id: waId,
          source_lang: cardSourceLang,
          mastery_score: 20,
          status: "learning",
          last_reviewed_at: nowIso,
        });

      if (!addErr) wordsAdded += 1;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        rankDelta: 1,
        wordsAdded,
      },
    },
    { headers: cors },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/training/quiz/complete",
  handleQuizCompleteOptions,
);
export const POST = withApiAccessLog(
  "/api/training/quiz/complete",
  handleQuizComplete,
);
