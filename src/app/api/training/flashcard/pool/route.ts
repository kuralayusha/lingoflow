import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { fetchTranslateProfileRow } from "@/lib/settings-service";
import {
  FLASHCARD_POOL_SIZE,
  isWordAnalysisRow,
  libraryCandidateWeight,
  normalizeLangParam,
  toFlashcardCardPayload,
  weightedSampleWithoutReplacement,
  type FlashcardCardPayload,
  type PoolSource,
} from "@/lib/training-flashcard";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { isAllowedLanguage } from "@/lib/languages";
import { NextResponse } from "next/server";

type PoolBody = {
  poolSource?: PoolSource;
  cardSourceLang?: string;
};

async function handleTrainingPoolOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleTrainingPool(request: Request) {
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

  let body: PoolBody;
  try {
    body = (await request.json()) as PoolBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Geçersiz JSON." },
      { status: 400, headers: cors },
    );
  }

  const poolSource = body.poolSource;
  const cardSourceLangRaw = typeof body.cardSourceLang === "string" ? body.cardSourceLang : "";
  const cardSourceLang = normalizeLangParam(cardSourceLangRaw);

  if (poolSource !== "library" && poolSource !== "global") {
    return NextResponse.json(
      { ok: false, error: "poolSource library veya global olmalı." },
      { status: 400, headers: cors },
    );
  }
  if (!cardSourceLang || !isAllowedLanguage(cardSourceLang)) {
    return NextResponse.json(
      { ok: false, error: "Geçerli bir kart kaynak dili seçin." },
      { status: 400, headers: cors },
    );
  }

  const { data: profile, error: profileErr } = await fetchTranslateProfileRow(
    supabase,
    user.id,
  );
  if (profileErr || !profile) {
    // log.error("training_pool_profile", profileErr);
    return NextResponse.json(
      { ok: false, error: "Profil okunamadı." },
      { status: 500, headers: cors },
    );
  }

  const targetLang = normalizeLangParam(profile.preferred_language || "en");
  if (!isAllowedLanguage(targetLang)) {
    return NextResponse.json(
      { ok: false, error: "Profil dil kodu geçersiz; ayarlardan güncelleyin." },
      { status: 400, headers: cors },
    );
  }

  const cards: FlashcardCardPayload[] = [];
  let warning: string | undefined;

  if (poolSource === "global") {
    const { data: rows, error: rpcErr } = await supabase.rpc(
      "pick_random_global_flashcard_words",
      {
        p_source_lang: cardSourceLang,
        p_target_lang: targetLang,
        p_limit: FLASHCARD_POOL_SIZE,
      },
    );

    if (rpcErr) {
      // log.error("training_pool_global_rpc", rpcErr);
      return NextResponse.json(
        { ok: false, error: "Havuz oluşturulamadı." },
        { status: 500, headers: cors },
      );
    }

    const list = (rows ?? []) as {
      id: string;
      term: string;
      meaning_json: unknown;
    }[];

    for (const row of list) {
      if (!isWordAnalysisRow(row.meaning_json)) continue;
      const card = toFlashcardCardPayload(row.id, row.term, row.meaning_json);
      if (card) cards.push(card);
    }

    if (cards.length < FLASHCARD_POOL_SIZE) {
      warning =
        cards.length === 0
          ? "Bu dil çifti için henüz yeterli kelime yok."
          : `Yalnızca ${cards.length} kelime bulundu (hedef ${FLASHCARD_POOL_SIZE}).`;
    }
  } else {
    const { data: rows, error: libErr } = await supabase
      .from("translate_user_tracked_words")
      .select(
        `
        id,
        word_analysis_id,
        mastery_score,
        last_reviewed_at,
        status,
        translate_word_analyses!word_analysis_id (
          id,
          term,
          meaning_json,
          source_lang,
          target_lang,
          version
        )
      `,
      )
      .eq("user_id", user.id)
      .eq("status", "learning")
      .eq("source_lang", cardSourceLang);

    if (libErr) {
      // log.error("training_pool_library", libErr);
      return NextResponse.json(
        { ok: false, error: "Kütüphane okunamadı." },
        { status: 500, headers: cors },
      );
    }

    type Row = {
      word_analysis_id: string;
      mastery_score: number;
      last_reviewed_at: string | null;
      translate_word_analyses:
        | {
            id: string;
            term: string;
            meaning_json: unknown;
            source_lang: string;
            target_lang: string;
            version: number;
          }
        | {
            id: string;
            term: string;
            meaning_json: unknown;
            source_lang: string;
            target_lang: string;
            version: number;
          }[]
        | null;
    };

    const candidates: Row[] = [];
    for (const raw of rows ?? []) {
      const r = raw as Row;
      const rel = r.translate_word_analyses;
      const wa = Array.isArray(rel) ? rel[0] : rel;
      if (!wa) continue;
      if (normalizeLangParam(wa.target_lang) !== targetLang) continue;
      if (wa.version !== 0) continue;
      if (!isWordAnalysisRow(wa.meaning_json)) continue;
      candidates.push(r);
    }

    const picked = weightedSampleWithoutReplacement(
      candidates,
      (c) => {
        const rel = c.translate_word_analyses;
        const wa = Array.isArray(rel) ? rel[0] : rel;
        const mj = wa?.meaning_json;
        if (!isWordAnalysisRow(mj)) return 0;
        return libraryCandidateWeight(
          Number(c.mastery_score ?? 0),
          c.last_reviewed_at,
        );
      },
      FLASHCARD_POOL_SIZE,
    );

    for (const c of picked) {
      const rel = c.translate_word_analyses;
      const wa = Array.isArray(rel) ? rel[0] : rel;
      if (!wa) continue;
      const card = toFlashcardCardPayload(
        c.word_analysis_id,
        wa.term,
        wa.meaning_json,
      );
      if (card) cards.push(card);
    }

    if (cards.length < FLASHCARD_POOL_SIZE) {
      warning =
        cards.length === 0
          ? "Bu dil çiftinde öğrenme durumunda kelime yok."
          : `Yalnızca ${cards.length} kelime bulundu (hedef ${FLASHCARD_POOL_SIZE}).`;
    }
  }

  // log.info("training_pool_ok", {
  //   poolSource,
  //   cardSourceLang,
  //   targetLang,
  //   count: cards.length,
  // });

  return NextResponse.json(
    {
      ok: true,
      data: {
        poolSource,
        cardSourceLang,
        targetLang,
        cards,
        warning,
      },
    },
    { headers: cors },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/training/flashcard/pool",
  handleTrainingPoolOptions,
);
export const POST = withApiAccessLog(
  "/api/training/flashcard/pool",
  handleTrainingPool,
);
