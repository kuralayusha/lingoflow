import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { fetchTranslateProfileRow } from "@/lib/settings-service";
import {
  normalizeLangParam,
  type PoolSource,
  type TrainingSessionSummaryItem,
} from "@/lib/training-flashcard";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { isAllowedLanguage } from "@/lib/languages";
import { NextResponse } from "next/server";

type CompleteBody = {
  poolSource?: PoolSource;
  cardSourceLang?: string;
  summary?: unknown;
};

function isSummaryItem(x: unknown): x is TrainingSessionSummaryItem {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.word_analysis_id === "string" &&
    typeof o.was_tracked === "boolean" &&
    (o.answer === "known" || o.answer === "unknown") &&
    (o.mastery_before === null || typeof o.mastery_before === "number") &&
    typeof o.mastery_after === "number"
  );
}

async function handleTrainingCompleteOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleTrainingComplete(request: Request) {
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
  const rawSummary = body.summary;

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
  if (!Array.isArray(rawSummary)) {
    return NextResponse.json(
      { ok: false, error: "summary bir dizi olmalı." },
      { status: 400, headers: cors },
    );
  }

  const summary: TrainingSessionSummaryItem[] = [];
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

  const { error: insErr } = await supabase.from("translate_training_sessions").insert({
    user_id: user.id,
    activity_type: "flashcard",
    pool_source: poolSource,
    card_source_lang: cardSourceLang,
    target_lang: targetLang,
    summary_json: summary,
  });

  if (insErr) {
    // log.error("training_complete_insert", insErr);
    return NextResponse.json(
      { ok: false, error: "Etkinlik kaydedilemedi." },
      { status: 500, headers: cors },
    );
  }

  const { error: rankErr } = await supabase.rpc("increment_translate_rank_points", {
    p_delta: 1,
  });

  if (rankErr) {
    // log.error("training_complete_rank", rankErr);
    return NextResponse.json(
      { ok: false, error: "Puan güncellenemedi." },
      { status: 500, headers: cors },
    );
  }

  // log.info("training_complete_ok", { poolSource, cards: summary.length });

  return NextResponse.json(
    { ok: true, data: { rankDelta: 1 } },
    { headers: cors },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/training/flashcard/complete",
  handleTrainingCompleteOptions,
);
export const POST = withApiAccessLog(
  "/api/training/flashcard/complete",
  handleTrainingComplete,
);
