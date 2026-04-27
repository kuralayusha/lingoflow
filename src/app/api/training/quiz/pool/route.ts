import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { fetchTranslateProfileRow } from "@/lib/settings-service";
import {
  QUIZ_POOL_SIZE,
  QUIZ_DISTRACTORS_COUNT,
  buildQuestionFromExample,
  pickDistractors,
  shuffleArray,
  upsertQuizQuestion,
  extractPos,
  extractRegister,
  isWordAnalysisWordRow,
  isContentWordPos,
  normalizeLangParam,
  libraryCandidateWeight,
  weightedSampleWithoutReplacement,
  type QuizQuestion,
} from "@/lib/training-quiz";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { getAdminClient } from "@/lib/supabase/admin";
import { isAllowedLanguage } from "@/lib/languages";
import { NextResponse } from "next/server";
import type { PoolSource } from "@/lib/training-flashcard";

type PoolBody = {
  poolSource?: PoolSource;
  cardSourceLang?: string;
};

async function handleQuizPoolOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleQuizPool(request: Request) {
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

  const adminSupabase = getAdminClient();
  if (!adminSupabase) {
    return NextResponse.json(
      { ok: false, error: "Sunucu yapılandırması eksik." },
      { status: 503, headers: cors },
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
  const cardSourceLangRaw =
    typeof body.cardSourceLang === "string" ? body.cardSourceLang : "";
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

  type WordRow = {
    wordAnalysisId: string;
    term: string;
    meaningJson: unknown;
    masteryScore: number;
    lastReviewedAt: string | null;
    hadTrackedRow: boolean;
  };

  let wordRows: WordRow[] = [];
  let warning: string | undefined;

  if (poolSource === "library") {
    const { data: rows, error: libErr } = await supabase
      .from("translate_user_tracked_words")
      .select(
        `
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
      return NextResponse.json(
        { ok: false, error: "Kütüphane okunamadı." },
        { status: 500, headers: cors },
      );
    }

    type LibRow = {
      word_analysis_id: string;
      mastery_score: number;
      last_reviewed_at: string | null;
      translate_word_analyses:
        | { id: string; term: string; meaning_json: unknown; source_lang: string; target_lang: string; version: number }
        | { id: string; term: string; meaning_json: unknown; source_lang: string; target_lang: string; version: number }[]
        | null;
    };

    const candidates: LibRow[] = [];
    for (const raw of rows ?? []) {
      const r = raw as LibRow;
      const rel = r.translate_word_analyses;
      const wa = Array.isArray(rel) ? rel[0] : rel;
      if (!wa) continue;
      if (normalizeLangParam(wa.target_lang) !== targetLang) continue;
      if (wa.version !== 0) continue;
      if (!isWordAnalysisWordRow(wa.meaning_json)) continue;
      // Sadece yeni şema (v2) kayıtlarından quiz üret — kalite güvencesi.
      if (wa.meaning_json.grammarSchemaVersion !== 2) continue;
      candidates.push(r);
    }

    const picked = weightedSampleWithoutReplacement(
      candidates,
      (c) => {
        const rel = c.translate_word_analyses;
        const wa = Array.isArray(rel) ? rel[0] : rel;
        return libraryCandidateWeight(
          Number(c.mastery_score ?? 0),
          c.last_reviewed_at,
        );
      },
      QUIZ_POOL_SIZE,
    );

    for (const c of picked) {
      const rel = c.translate_word_analyses;
      const wa = Array.isArray(rel) ? rel[0] : rel;
      if (!wa) continue;
      wordRows.push({
        wordAnalysisId: c.word_analysis_id,
        term: wa.term,
        meaningJson: wa.meaning_json,
        masteryScore: Number(c.mastery_score ?? 0),
        lastReviewedAt: c.last_reviewed_at,
        hadTrackedRow: true,
      });
    }

    if (wordRows.length < QUIZ_POOL_SIZE) {
      warning =
        wordRows.length === 0
          ? "Bu dil çiftinde öğrenme durumunda kelime yok."
          : `Yalnızca ${wordRows.length} kelime bulundu (hedef ${QUIZ_POOL_SIZE}).`;
    }
  } else {
    const { data: rows, error: rpcErr } = await supabase.rpc(
      "pick_random_global_flashcard_words",
      {
        p_source_lang: cardSourceLang,
        p_target_lang: targetLang,
        p_limit: QUIZ_POOL_SIZE,
      },
    );

    if (rpcErr) {
      return NextResponse.json(
        { ok: false, error: "Havuz oluşturulamadı." },
        { status: 500, headers: cors },
      );
    }

    for (const row of (rows ?? []) as { id: string; term: string; meaning_json: unknown }[]) {
      if (!isWordAnalysisWordRow(row.meaning_json)) continue;
      // Sadece yeni şema (v2) kayıtlarından quiz üret — kalite güvencesi.
      if (row.meaning_json.grammarSchemaVersion !== 2) continue;
      wordRows.push({
        wordAnalysisId: row.id,
        term: row.term,
        meaningJson: row.meaning_json,
        masteryScore: 0,
        lastReviewedAt: null,
        hadTrackedRow: false,
      });
    }

    if (wordRows.length < QUIZ_POOL_SIZE) {
      warning =
        wordRows.length === 0
          ? "Bu dil çifti için henüz yeterli kelime yok."
          : `Yalnızca ${wordRows.length} kelime bulundu (hedef ${QUIZ_POOL_SIZE}).`;
    }
  }

  const sessionId = crypto.randomUUID();
  const questions: QuizQuestion[] = [];

  for (const wr of wordRows) {
    if (!isWordAnalysisWordRow(wr.meaningJson)) continue;
    const mj = wr.meaningJson;
    const examples = mj.examples ?? [];
    if (examples.length === 0) continue;

    const pos = extractPos(mj);
    // Strict mode: POS bilinmiyorsa veya fonksiyon kelimeyse (ADP/DET/PRON/AUX/…) quiz öznesi yapma.
    if (!pos || !isContentWordPos(pos)) continue;

    let built: { questionText: string; correctAnswer: string } | null = null;
    let exampleIndex = -1;
    for (let i = 0; i < examples.length; i++) {
      const attempt = buildQuestionFromExample(wr.term, examples[i]);
      if (attempt) {
        built = attempt;
        exampleIndex = i;
        break;
      }
    }
    if (!built || exampleIndex < 0) continue;

    const register = extractRegister(mj);
    const collocations = mj.analysis?.collocations ?? [];

    const distractors = await pickDistractors(supabase, {
      correctAnswer: built.correctAnswer,
      collocations,
      pos,
      sourceLang: cardSourceLang,
      targetLang,
      n: QUIZ_DISTRACTORS_COUNT,
    });

    const questionId = await upsertQuizQuestion(adminSupabase, {
      wordAnalysisId: wr.wordAnalysisId,
      questionText: built.questionText,
      correctAnswer: built.correctAnswer,
      distractors,
      pos,
      register,
      sourceLang: cardSourceLang,
      targetLang,
      exampleIndex,
    });
    if (!questionId) continue;

    const options = shuffleArray([built.correctAnswer, ...distractors]);

    questions.push({
      questionId,
      wordAnalysisId: wr.wordAnalysisId,
      term: wr.term,
      questionText: built.questionText,
      correctAnswer: built.correctAnswer,
      options,
      translation: mj.translation ?? "",
    });
  }

  logQuizQuestionSet({
    poolSource,
    cardSourceLang,
    targetLang,
    sessionId,
    questions,
    warning,
  });

  return NextResponse.json(
    {
      ok: true,
      data: {
        poolSource,
        cardSourceLang,
        targetLang,
        sessionId,
        questions,
        warning,
      },
    },
    { headers: cors },
  );
}

function logQuizQuestionSet(opts: {
  poolSource: string;
  cardSourceLang: string;
  targetLang: string;
  sessionId: string;
  questions: QuizQuestion[];
  warning?: string;
}): void {
  const { poolSource, cardSourceLang, targetLang, sessionId, questions, warning } = opts;
  const DASH = "─".repeat(72);

  const lines: string[] = [
    `┌─ 🧩 QUIZ QUESTION SET  pool=${poolSource}  ${cardSourceLang}→${targetLang}  count=${questions.length}  session=${sessionId}`,
  ];

  if (warning) {
    lines.push(`│  ⚠️  ${warning}`);
    lines.push(`│  ${DASH}`);
  }

  questions.forEach((q, i) => {
    const correctIdx = q.options.findIndex(
      (o) => o.toLowerCase() === q.correctAnswer.toLowerCase(),
    );
    const optionStr = q.options
      .map((o, idx) => (idx === correctIdx ? `[✓ ${o}]` : o))
      .join("  |  ");

    lines.push(`│  ${String(i + 1).padStart(2)}. "${q.term}"  (id=${q.questionId.slice(0, 8)}…)`);
    lines.push(`│      Q: ${q.questionText}`);
    lines.push(`│      A: ${optionStr}`);
    if (q.translation) {
      lines.push(`│      T: ${q.translation}`);
    }
    if (i < questions.length - 1) {
      lines.push(`│`);
    }
  });

  lines.push(`└${DASH}`);
  console.log(lines.join("\n"));
}

export const OPTIONS = withApiAccessLog(
  "/api/training/quiz/pool",
  handleQuizPoolOptions,
);
export const POST = withApiAccessLog("/api/training/quiz/pool", handleQuizPool);
