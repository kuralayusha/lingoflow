import { getCorsHeaders } from "@/lib/cors";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import {
  clampUdPartsPhrase,
  clampUdPartsSentence,
  isDictionaryAnalysisPayload,
  isParagraphAnalysisPayload,
  isPhraseAnalysisPayload,
  isSentenceAnalysisPayload,
  normalizeDictionaryPayload,
  normalizeParagraphPayload,
  normalizePhrasePayload,
  normalizeSentencePayload,
  repairParagraphPayload,
  validateParagraphAgainstOriginal,
} from "@/lib/translate-prompts";
import type { ParagraphAnalysisPayload } from "@/lib/translate-prompts/types";
import { isUdType } from "@/lib/translate-prompts/ud-codes";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { getAdminClient } from "@/lib/supabase/admin";
import { getTrackedEntryIdForWordAnalysis } from "@/lib/user-tracked-words";
import {
  getWordAnalysisV0Row,
  getWordAnalysisV0RowIfUniqueForTermAndTarget,
  normalizeSourceLangCode,
  normalizeTerm,
} from "@/lib/word-analysis-store";
import { NextResponse } from "next/server";

const KINDS = ["paragraph", "sentence", "phrase", "word"] as const;
type Kind = (typeof KINDS)[number];

function tableForKind(kind: string): string | null {
  if (kind === "paragraph") return "translate_paragraph_analyses";
  if (kind === "sentence") return "translate_sentence_analyses";
  if (kind === "phrase") return "translate_phrase_analyses";
  if (kind === "word") return "translate_dictionary_entries";
  return null;
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const { kind: rawKind, id } = await context.params;
  const kind = rawKind.trim().toLowerCase() as Kind;

  if (!KINDS.includes(kind)) {
    return NextResponse.json(
      { ok: false, error: "Invalid content kind." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const table = tableForKind(kind);
  if (!table || !id?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Not found." },
      { status: 404, headers: getCorsHeaders(request) },
    );
  }

  let auth: Awaited<ReturnType<typeof resolveRequestAuth>>;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const { supabase, user } = auth;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const { data: row, error } = await supabase
    .from(table)
    .select("id, source_lang, target_lang, original_text, is_private, ai_payload")
    .eq("id", id.trim())
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    log.error("translate_history_detail_fail", error);
    return NextResponse.json(
      { ok: false, error: "Could not load analysis." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  if (!row) {
    return NextResponse.json(
      { ok: false, error: "Not found." },
      { status: 404, headers: getCorsHeaders(request) },
    );
  }

  const sourceLang = normalizeSourceLangCode(String(row.source_lang ?? ""));
  const targetLang = normalizeSourceLangCode(String(row.target_lang ?? ""));
  const originalText = String(row.original_text ?? "");
  const isPrivate = Boolean(row.is_private);
  const selectionText = originalText;

  if (kind === "paragraph") {
    const pNorm = normalizeParagraphPayload(row.ai_payload);
    if (!isParagraphAnalysisPayload(pNorm)) {
      return NextResponse.json(
        { ok: false, error: "Stored paragraph analysis is invalid." },
        { status: 502, headers: getCorsHeaders(request) },
      );
    }
    let p: ParagraphAnalysisPayload = pNorm;
    if (!validateParagraphAgainstOriginal(originalText, p)) {
      const repaired = repairParagraphPayload(originalText, p);
      if (repaired) p = repaired;
    }
    if (!validateParagraphAgainstOriginal(originalText, p)) {
      return NextResponse.json(
        { ok: false, error: "Stored paragraph analysis no longer matches the original text." },
        { status: 502, headers: getCorsHeaders(request) },
      );
    }
    log.info("translate_history_detail_ok", { kind, id });
    return NextResponse.json(
      {
        ok: true,
        kind: "paragraph",
        recordId: String(row.id),
        sourceLang,
        targetLang,
        isPrivate,
        data: p,
        fromCache: true,
        selectionText,
      },
      { headers: getCorsHeaders(request) },
    );
  }

  if (kind === "sentence") {
    const sNorm = normalizeSentencePayload(row.ai_payload);
    if (!isSentenceAnalysisPayload(sNorm)) {
      return NextResponse.json(
        { ok: false, error: "Stored sentence analysis is invalid." },
        { status: 502, headers: getCorsHeaders(request) },
      );
    }
    log.info("translate_history_detail_ok", { kind, id });
    return NextResponse.json(
      {
        ok: true,
        kind: "sentence",
        recordId: String(row.id),
        sourceLang,
        targetLang,
        isPrivate,
        data: clampUdPartsSentence(sNorm),
        fromCache: true,
        selectionText,
      },
      { headers: getCorsHeaders(request) },
    );
  }

  if (kind === "phrase") {
    const phNorm = normalizePhrasePayload(row.ai_payload);
    if (!isPhraseAnalysisPayload(phNorm)) {
      return NextResponse.json(
        { ok: false, error: "Stored phrase analysis is invalid." },
        { status: 502, headers: getCorsHeaders(request) },
      );
    }
    log.info("translate_history_detail_ok", { kind, id });
    return NextResponse.json(
      {
        ok: true,
        kind: "phrase",
        recordId: String(row.id),
        sourceLang,
        targetLang,
        isPrivate,
        data: clampUdPartsPhrase(phNorm),
        fromCache: true,
        selectionText,
      },
      { headers: getCorsHeaders(request) },
    );
  }

  const dictNorm = normalizeDictionaryPayload(row.ai_payload);
  if (!isDictionaryAnalysisPayload(dictNorm)) {
    return NextResponse.json(
      { ok: false, error: "Stored word analysis is invalid." },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }
  const dictPayload = {
    ...dictNorm,
    udHeadCategory: isUdType(dictNorm.udHeadCategory) ? dictNorm.udHeadCategory : "X",
  };

  /** Yer imi / kütüphane takibi translate_word_analyses id ister; geçmiş satırı dictionary kaydıdır. */
  let wordAnalysisId: string | null = null;
  const admin = getAdminClient();
  const term = normalizeTerm(originalText);
  if (admin && term.length > 0) {
    let waRow = await getWordAnalysisV0Row(admin, term, sourceLang, targetLang);
    if (waRow?.meaningJson.inputType === "word") {
      wordAnalysisId = waRow.id;
    } else {
      const uniqueFallback = await getWordAnalysisV0RowIfUniqueForTermAndTarget(
        admin,
        term,
        targetLang,
      );
      if (uniqueFallback?.meaningJson.inputType === "word") {
        wordAnalysisId = uniqueFallback.id;
      }
    }
  }

  const libraryTrackedEntryId =
    wordAnalysisId && admin
      ? await getTrackedEntryIdForWordAnalysis(admin, user.id, wordAnalysisId)
      : null;

  log.info("translate_history_detail_ok", { kind, id });
  return NextResponse.json(
    {
      ok: true,
      kind: "word",
      recordId: String(row.id),
      sourceLang,
      targetLang,
      isPrivate,
      data: dictPayload,
      fromCache: true,
      selectionText,
      ...(wordAnalysisId
        ? {
            wordAnalysisId,
            libraryTrackedEntryId,
          }
        : {}),
    },
    { headers: getCorsHeaders(request) },
  );
}
