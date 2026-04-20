import { getCorsHeaders } from "@/lib/cors";
import { dictionaryPayloadToLearnerAnalysis, learnerWordToDictionaryPayload } from "@/lib/dictionary-bridge";
import { isAllowedLanguage } from "@/lib/languages";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import {
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsWithEnsure,
  getTargetLanguage,
} from "@/lib/settings-service";
import {
  buildClassifyPrompt,
  buildClassifyResponseSchema,
  buildDictionaryWordPrompt,
  buildDictionaryWordResponseSchema,
  buildParagraphPrompt,
  buildParagraphResponseSchema,
  buildPhrasePrompt,
  buildPhraseResponseSchema,
  buildSentencePrompt,
  buildSentenceResponseSchema,
  clampUdPartsPhrase,
  clampUdPartsSentence,
  isClassifyResult,
  isDictionaryAnalysisPayload,
  isParagraphAnalysisPayload,
  isPhraseAnalysisPayload,
  isSentenceAnalysisPayload,
  normalizeClassifyPayload,
  normalizeDictionaryPayload,
  normalizeParagraphPayload,
  normalizePhrasePayload,
  normalizeSentencePayload,
  repairParagraphPayload,
  validateParagraphAgainstOriginal,
} from "@/lib/translate-prompts";
import type {
  DictionaryAnalysisPayload,
  ParagraphAnalysisPayload,
} from "@/lib/translate-prompts/types";
import { buildSourceLangProbeOrder, rankingForClassifyPrompt } from "@/lib/translate-source-lang-ranking";
import {
  contentFingerprint,
  findCachedAnalysisByFingerprint,
  incrementSourceLangUsage,
  insertDictionaryEntry,
  insertParagraphAnalysis,
  insertPhraseAnalysis,
  insertSentenceAnalysis,
} from "@/lib/translate-analysis-store";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  getRequestAuthTransportDebug,
  resolveRequestAuth,
} from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import {
  ensureUserTracksWordAnalysis,
  getTrackedEntryIdForWordAnalysis,
} from "@/lib/user-tracked-words";
import {
  getMaxVersion,
  getWordAnalysisV0Row,
  getWordAnalysisV0RowIfUniqueForTermAndTarget,
  hasWordAnalysisV0,
  incrementWordAnalysisViewCount,
  insertWordAnalysisRow,
  isLikelySingleWordForCache,
  normalizeSourceLangCode,
  normalizeTerm,
  resolveSourceLangForStorage,
  selectionAllowsProfileSourceLock,
} from "@/lib/word-analysis-store";
import type { Schema } from "@google/generative-ai";
import { isUdType } from "@/lib/translate-prompts/ud-codes";
import { GoogleGenerativeAI } from "@google/generative-ai";
import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const MAX_TEXT_LEN = 50000;
const TOKENS_PER_MILLION = 1_000_000;
const FALLBACK_LANG_CHAIN = ["en", "de", "tr", "fr", "es"];

/** Ham Gemini JSON çıktısı log satırı için üst sınır (env ile 0–500000 arası). */
function maxAiResponseLogChars(): number {
  const raw = process.env.TRANSLATE_AI_RESPONSE_LOG_MAX_CHARS;
  const n = raw === undefined ? 8192 : Number(raw);
  if (!Number.isFinite(n) || n < 0) return 8192;
  return Math.min(Math.floor(n), 500_000);
}

type GeminiUsageMetadata = {
  promptTokenCount?: unknown;
  candidatesTokenCount?: unknown;
  totalTokenCount?: unknown;
};

function parsePricePer1M(raw: string | undefined): {
  value: number;
  valid: boolean;
} {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { value: 0, valid: false };
  }
  return { value: parsed, valid: true };
}

function toTokenCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    return 0;
  return Math.floor(value);
}

function displayLangName(code: string): string {
  const c = code.trim().toLowerCase().slice(0, 8);
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(c) ?? c;
  } catch {
    return c;
  }
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const started = performance.now();
  log.info("translate_post_start", { path: "/api/translate" });
  log.info("translate_auth_transport", getRequestAuthTransportDebug(request));

  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
  const inputPrice = parsePricePer1M(process.env.GEMINI_INPUT_PRICE_PER_1M_USD);
  const outputPrice = parsePricePer1M(
    process.env.GEMINI_OUTPUT_PRICE_PER_1M_USD,
  );
  const inputPricePer1MUsd = inputPrice.value;
  const outputPricePer1MUsd = outputPrice.value;
  const pricingConfigured = inputPrice.valid && outputPrice.valid;

  if (!apiKey) {
    log.error("translate_missing_gemini_key", undefined);
    return NextResponse.json(
      { ok: false, error: "Server configuration is incomplete." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const text =
    typeof body === "object" &&
    body !== null &&
    "text" in body &&
    typeof (body as { text: unknown }).text === "string"
      ? (body as { text: string }).text.trim()
      : null;

  const refresh =
    typeof body === "object" &&
    body !== null &&
    "refresh" in body &&
    (body as { refresh: unknown }).refresh === true;

  const parentSentence =
    typeof body === "object" &&
    body !== null &&
    "parentSentence" in body &&
    typeof (body as { parentSentence: unknown }).parentSentence === "string"
      ? (body as { parentSentence: string }).parentSentence.trim()
      : "";

  const acceptHdr = request.headers.get("accept")?.toLowerCase() ?? "";
  const translateNdjsonRequested = acceptHdr.includes("application/x-ndjson");

  if (!text) {
    return NextResponse.json(
      { ok: false, error: "Text is required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (text.length > MAX_TEXT_LEN) {
    return NextResponse.json(
      { ok: false, error: `Text must be at most ${MAX_TEXT_LEN} characters.` },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  let auth: Awaited<ReturnType<typeof resolveRequestAuth>> | null = null;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
  }

  if (!auth) {
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const { supabase, user } = auth;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Please sign in to use translation." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const bodyTargetRaw =
    typeof body === "object" &&
    body !== null &&
    "targetLanguage" in body &&
    typeof (body as { targetLanguage: unknown }).targetLanguage === "string"
      ? (body as { targetLanguage: string }).targetLanguage.trim()
      : "";

  if (bodyTargetRaw !== "" && !isAllowedLanguage(bodyTargetRaw)) {
    return NextResponse.json(
      { ok: false, error: "Invalid target language." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  let targetLanguage: string;
  let translateProfile: Awaited<
    ReturnType<typeof fetchTranslateProfileRow>
  >["data"] = null;
  try {
    const { data: profile } = await fetchTranslateProfileRow(supabase, user.id);
    translateProfile = profile;
    if (bodyTargetRaw !== "") {
      targetLanguage = bodyTargetRaw;
    } else {
      let resolved: string | null = profile?.preferred_language ?? null;
      if (!resolved) {
        resolved = await getTargetLanguage();
      }
      targetLanguage = resolved ?? "en";
    }
  } catch (e) {
    log.error("translate_settings_read_fail", e);
    return NextResponse.json(
      { ok: false, error: "Could not read language setting." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const preferredSourceLangRaw = translateProfile?.source_language?.trim() ?? "";
  const preferredSourceLang =
    preferredSourceLangRaw.length >= 2
      ? normalizeSourceLangCode(preferredSourceLangRaw)
      : null;

  const autoAddToLibrary = translateProfile?.auto_add_to_library !== false;

  const targetLang = normalizeSourceLangCode(targetLanguage);
  const fingerprint = contentFingerprint(text, targetLang);
  const admin = getAdminClient();

  const statsRes = await fetchTranslateProfileStatsWithEnsure(supabase, user.id);
  const stats = statsRes.data;

  const probeOrder = buildSourceLangProbeOrder({
    sourceLangPercentage: stats?.source_lang_percentage,
    sourceLangMix: stats?.source_lang_mix,
    fallbackChain: FALLBACK_LANG_CHAIN,
  });

  /** v2 önbellek: aynı parmak izi + hedef dil */
  if (!refresh && admin) {
    const hit = await findCachedAnalysisByFingerprint(
      admin,
      user.id,
      fingerprint,
      targetLang,
    );
    const fingerprintCacheMatchesPreferred =
      !hit ||
      !preferredSourceLang ||
      normalizeSourceLangCode(hit.sourceLang) === preferredSourceLang;
    if (hit && fingerprintCacheMatchesPreferred) {
      const payload = hit.aiPayload;
      if (hit.kind === "paragraph" && isParagraphAnalysisPayload(payload)) {
        return NextResponse.json(
          {
            ok: true,
            kind: "paragraph",
            recordId: hit.id,
            sourceLang: normalizeSourceLangCode(hit.sourceLang),
            targetLang,
            isPrivate: hit.isPrivate,
            data: payload,
            fromCache: true,
          },
          { headers: getCorsHeaders(request) },
        );
      }
      if (hit.kind === "sentence" && isSentenceAnalysisPayload(payload)) {
        return NextResponse.json(
          {
            ok: true,
            kind: "sentence",
            recordId: hit.id,
            sourceLang: normalizeSourceLangCode(hit.sourceLang),
            targetLang,
            isPrivate: hit.isPrivate,
            data: clampUdPartsSentence(payload),
            fromCache: true,
          },
          { headers: getCorsHeaders(request) },
        );
      }
      if (hit.kind === "phrase" && isPhraseAnalysisPayload(payload)) {
        return NextResponse.json(
          {
            ok: true,
            kind: "phrase",
            recordId: hit.id,
            sourceLang: normalizeSourceLangCode(hit.sourceLang),
            targetLang,
            isPrivate: hit.isPrivate,
            data: clampUdPartsPhrase(payload),
            fromCache: true,
          },
          { headers: getCorsHeaders(request) },
        );
      }
      if (hit.kind === "word" && isDictionaryAnalysisPayload(payload)) {
        const term = normalizeTerm(text);
        const slHit = normalizeSourceLangCode(hit.sourceLang);
        /** Parmak izi kaydı dictionary satırından gelir; tek dildeki v0 araması başarısız olunca `wordAnalysisId` eksik kalıyordu (yer imi düğmesi yoktu). Global kelime önbelleği ile aynı çözümleme sırasını kullan. */
        let wordAnalysisId: string | null = null;
        let trackSourceLang = slHit;
        if (admin && term) {
          let waRow = await getWordAnalysisV0Row(admin, term, slHit, targetLang);
          if (waRow?.meaningJson.inputType === "word") {
            wordAnalysisId = waRow.id;
            trackSourceLang = normalizeSourceLangCode(waRow.sourceLang);
          } else {
            const wordProbeOrder = preferredSourceLang
              ? [preferredSourceLang]
              : probeOrder;
            for (const slTry of wordProbeOrder) {
              const row = await getWordAnalysisV0Row(admin, term, slTry, targetLang);
              if (row?.meaningJson.inputType === "word") {
                wordAnalysisId = row.id;
                trackSourceLang = normalizeSourceLangCode(row.sourceLang);
                break;
              }
            }
            if (!wordAnalysisId && !preferredSourceLang) {
              const uniqueFallback = await getWordAnalysisV0RowIfUniqueForTermAndTarget(
                admin,
                term,
                targetLang,
              );
              if (uniqueFallback?.meaningJson.inputType === "word") {
                wordAnalysisId = uniqueFallback.id;
                trackSourceLang = normalizeSourceLangCode(uniqueFallback.sourceLang);
              }
            }
          }
        }
        if (wordAnalysisId && autoAddToLibrary) {
          const tr = await ensureUserTracksWordAnalysis(
            admin!,
            user.id,
            wordAnalysisId,
            trackSourceLang,
          );
          if (!tr.ok) {
            log.warn("translate_track_word_insert_fail", { message: tr.message });
          }
        }
        const libraryTrackedEntryId =
          wordAnalysisId && admin
            ? await getTrackedEntryIdForWordAnalysis(admin, user.id, wordAnalysisId)
            : null;
        return NextResponse.json(
          {
            ok: true,
            kind: "word",
            recordId: hit.id,
            sourceLang: slHit,
            targetLang,
            isPrivate: hit.isPrivate,
            data: payload,
            fromCache: true,
            ...(wordAnalysisId
              ? { wordAnalysisId, libraryTrackedEntryId }
              : {}),
          },
          { headers: getCorsHeaders(request) },
        );
      }
    }
  }

  /** Global kelime önbelleği (translate_word_analyses) — yalnız tek token */
  if (!refresh && admin && isLikelySingleWordForCache(text)) {
    const term = normalizeTerm(text);
    let cachedRow = null as Awaited<ReturnType<typeof getWordAnalysisV0Row>>;
    const wordProbeOrder = preferredSourceLang
      ? [preferredSourceLang]
      : probeOrder;
    for (const slTry of wordProbeOrder) {
      const row = await getWordAnalysisV0Row(admin, term, slTry, targetLang);
      if (row?.meaningJson.inputType === "word") {
        cachedRow = row;
        break;
      }
    }
    if (!cachedRow && !preferredSourceLang) {
      const uniqueFallback = await getWordAnalysisV0RowIfUniqueForTermAndTarget(
        admin,
        term,
        targetLang,
      );
      if (uniqueFallback?.meaningJson.inputType === "word") {
        cachedRow = uniqueFallback;
      }
    }
    if (cachedRow && cachedRow.meaningJson.inputType === "word") {
      if (autoAddToLibrary) {
        const tr = await ensureUserTracksWordAnalysis(
          admin,
          user.id,
          cachedRow.id,
          cachedRow.sourceLang,
        );
        if (!tr.ok) {
          log.warn("translate_track_word_insert_fail", { message: tr.message });
        }
      }
      void incrementWordAnalysisViewCount(admin, term, cachedRow.sourceLang, targetLang);
      const dict = learnerWordToDictionaryPayload(cachedRow.meaningJson, targetLang);
      const libraryTrackedEntryId = await getTrackedEntryIdForWordAnalysis(
        admin,
        user.id,
        cachedRow.id,
      );
      return NextResponse.json(
        {
          ok: true,
          kind: "word",
          recordId: cachedRow.id,
          wordAnalysisId: cachedRow.id,
          libraryTrackedEntryId,
          sourceLang: normalizeSourceLangCode(cachedRow.sourceLang),
          targetLang,
          isPrivate: false,
          data: dict,
          fromCache: true,
          legacyWordCache: true,
        },
        { headers: getCorsHeaders(request) },
      );
    }
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  let totalPromptTokens = 0;
  let totalCandidateTokens = 0;

  async function generateJsonOnce(
    schemaLabel: string,
    responseSchema: Schema,
    prompt: string,
  ): Promise<{ parsed: unknown; usage: GeminiUsageMetadata | undefined }> {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema,
      },
    });
    log.info("translate_gemini_call", { schemaLabel, promptCharLength: prompt.length });
    const result = await model.generateContent(prompt);
    const usageMetadata = (
      result.response as { usageMetadata?: GeminiUsageMetadata }
    ).usageMetadata;
    totalPromptTokens += toTokenCount(usageMetadata?.promptTokenCount);
    totalCandidateTokens += toTokenCount(usageMetadata?.candidatesTokenCount);
    const out = result.response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(out);
    } catch (e) {
      log.error("translate_json_parse_fail", e, { snippet: out?.slice(0, 200) });
      throw new Error("parse");
    }
    const maxLog = maxAiResponseLogChars();
    if (maxLog > 0) {
      const truncated = out.length > maxLog;
      log.info("translate_gemini_ai_response", {
        schemaLabel,
        responseCharLength: out.length,
        truncated,
        ...(truncated
          ? { responsePreview: out.slice(0, maxLog) }
          : { responseParsed: parsed }),
      });
    } else {
      log.info("translate_gemini_ai_response", {
        schemaLabel,
        responseCharLength: out.length,
        bodyOmitted: true,
      });
    }
    return { parsed, usage: usageMetadata };
  }

  async function executeTranslateGeminiPipeline(
    pText: string,
    pUser: User,
    onClassified?: (payload: unknown) => void,
  ): Promise<{ next: NextResponse } | { body: Record<string, unknown> }> {
  try {
    const ranking = rankingForClassifyPrompt(
      stats?.source_lang_percentage,
      stats?.source_lang_mix,
    );
    const classifyPrompt = buildClassifyPrompt({
      selectedText: pText,
      targetLangCode: targetLang,
      sourceLangRanking: ranking,
      preferredSourceLang,
    });
    const classifyRaw = await generateJsonOnce(
      "classify",
      buildClassifyResponseSchema(),
      classifyPrompt,
    );
    const classified = normalizeClassifyPayload(classifyRaw.parsed);
    if (!isClassifyResult(classified)) {
      return {
        next: NextResponse.json(
          { ok: false, error: "Invalid classification response." },
          { status: 502, headers: getCorsHeaders(request) },
        ),
      };
    }

    if (!classified.isValid) {
      return {
        next: NextResponse.json(
          {
            ok: false,
            error:
              "Seçilen metin anlamlı bir ifade olarak sınıflandırılamadı. Lütfen başka bir metin deneyin.",
            code: "invalid_selection",
          },
          { status: 422, headers: getCorsHeaders(request) },
        ),
      };
    }

    /** Sınıflandırıcının ham kaynak kodu — rozet / API gövdesi için (profil kilidi uygulanmaz). */
    const classifierSourceLang = normalizeSourceLangCode(classified.source_lang);

    let classifiedSourceLang = classifierSourceLang;
    if (
      preferredSourceLang &&
      selectionAllowsProfileSourceLock(pText)
    ) {
      classifiedSourceLang = preferredSourceLang;
    }
    /** Kaynak dil: yalnızca Gemini classify (+ profil kaynak kilidi); franc kullanılmaz */
    const sourceLang = resolveSourceLangForStorage(pText, classifiedSourceLang, {
      preferredSource: preferredSourceLang,
    });
    /** İstemci rozeti ve JSON `sourceLang`: her zaman sınıflandırıcının algıladığı dil. */
    const displaySourceLang =
      classifierSourceLang.length >= 2 ? classifierSourceLang : sourceLang;
    if (admin) {
      await incrementSourceLangUsage(admin, pUser.id, sourceLang);
    }

    const ct = classified.content_type;
    if (
      ct === "paragraph" ||
      ct === "sentence" ||
      ct === "phrase" ||
      ct === "word"
    ) {
      onClassified?.({
        ok: true,
        phase: "classified",
        sourceLang: displaySourceLang,
        targetLang,
        kind: ct,
      });
    }

    const sourceLangName = displayLangName(sourceLang);
    const targetLangName = displayLangName(targetLang);
    const isPrivate = classified.isPrivate;

    let recordId: string;
    let responseBody: Record<string, unknown>;

    switch (classified.content_type) {
      case "paragraph": {
        const prompt = buildParagraphPrompt({
          original: pText,
          sourceLang,
          targetLang,
          sourceLangName,
          targetLangName,
        });
        const r = await generateJsonOnce(
          "paragraph",
          buildParagraphResponseSchema(),
          prompt,
        );
        const pNorm = normalizeParagraphPayload(r.parsed);
        if (!isParagraphAnalysisPayload(pNorm)) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Invalid paragraph analysis." },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }
        let p: ParagraphAnalysisPayload = pNorm;
        if (!validateParagraphAgainstOriginal(pText, p)) {
          const repaired = repairParagraphPayload(pText, p);
          if (repaired) {
            p = repaired;
            log.info("translate_paragraph_indices_repaired", {
              sentences: p.sentences.length,
              n: pText.length,
            });
          }
        }
        if (!validateParagraphAgainstOriginal(pText, p)) {
          log.warn("translate_paragraph_index_mismatch", {
            n: pText.length,
            sentences: p.sentences.length,
          });
          return {
            next: NextResponse.json(
              {
                ok: false,
                error: "Paragraph segmentation did not match the original text.",
              },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }
        if (!admin) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Server configuration is incomplete." },
              { status: 503, headers: getCorsHeaders(request) },
            ),
          };
        }
        const ins = await insertParagraphAnalysis(admin, {
          userId: pUser.id,
          sourceLang,
          targetLang,
          originalText: pText,
          fingerprint,
          isPrivate,
          aiPayload: p,
        });
        if (!ins.ok) {
          log.error("translate_paragraph_insert_fail", ins.error);
          return {
            next: NextResponse.json(
              { ok: false, error: "Could not save analysis." },
              { status: 500, headers: getCorsHeaders(request) },
            ),
          };
        }
        recordId = ins.id;
        responseBody = {
          ok: true,
          kind: "paragraph",
          recordId,
          sourceLang: displaySourceLang,
          targetLang,
          isPrivate,
          data: p,
          fromCache: false,
        };
        break;
      }
      case "sentence": {
        const prompt = buildSentencePrompt({
          sentence: pText,
          sourceLang,
          targetLang,
          sourceLangName,
          targetLangName,
        });
        const r = await generateJsonOnce(
          "sentence",
          buildSentenceResponseSchema(),
          prompt,
        );
        let p = normalizeSentencePayload(r.parsed);
        if (!isSentenceAnalysisPayload(p)) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Invalid sentence analysis." },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }
        p = clampUdPartsSentence(p);
        if (!admin) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Server configuration is incomplete." },
              { status: 503, headers: getCorsHeaders(request) },
            ),
          };
        }
        const ins = await insertSentenceAnalysis(admin, {
          userId: pUser.id,
          sourceLang,
          targetLang,
          originalText: pText,
          fingerprint,
          isPrivate,
          aiPayload: p,
        });
        if (!ins.ok) {
          log.error("translate_sentence_insert_fail", ins.error);
          return {
            next: NextResponse.json(
              { ok: false, error: "Could not save analysis." },
              { status: 500, headers: getCorsHeaders(request) },
            ),
          };
        }
        recordId = ins.id;
        responseBody = {
          ok: true,
          kind: "sentence",
          recordId,
          sourceLang: displaySourceLang,
          targetLang,
          isPrivate,
          data: p,
          fromCache: false,
        };
        break;
      }
      case "phrase": {
        const prompt = buildPhrasePrompt({
          phrase: pText,
          sourceLang,
          targetLang,
          sourceLangName,
          targetLangName,
        });
        const r = await generateJsonOnce(
          "phrase",
          buildPhraseResponseSchema(),
          prompt,
        );
        let p = normalizePhrasePayload(r.parsed);
        if (!isPhraseAnalysisPayload(p)) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Invalid phrase analysis." },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }
        p = clampUdPartsPhrase(p);
        if (!admin) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Server configuration is incomplete." },
              { status: 503, headers: getCorsHeaders(request) },
            ),
          };
        }
        const ins = await insertPhraseAnalysis(admin, {
          userId: pUser.id,
          sourceLang,
          targetLang,
          originalText: pText,
          fingerprint,
          isPrivate,
          aiPayload: p,
        });
        if (!ins.ok) {
          log.error("translate_phrase_insert_fail", ins.error);
          return {
            next: NextResponse.json(
              { ok: false, error: "Could not save analysis." },
              { status: 500, headers: getCorsHeaders(request) },
            ),
          };
        }
        recordId = ins.id;
        responseBody = {
          ok: true,
          kind: "phrase",
          recordId,
          sourceLang: displaySourceLang,
          targetLang,
          isPrivate,
          data: p,
          fromCache: false,
        };
        break;
      }
      case "word": {
        const prompt = buildDictionaryWordPrompt({
          word: pText,
          sourceLang,
          targetLang,
          sourceLangName,
          targetLangName,
          parentSentence: parentSentence || undefined,
        });
        const r = await generateJsonOnce(
          "dictionary",
          buildDictionaryWordResponseSchema(),
          prompt,
        );
        const dictNorm = normalizeDictionaryPayload(r.parsed);
        if (!isDictionaryAnalysisPayload(dictNorm)) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Invalid dictionary analysis." },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }
        const dictPayload: DictionaryAnalysisPayload = {
          ...dictNorm,
          udHeadCategory: isUdType(dictNorm.udHeadCategory)
            ? dictNorm.udHeadCategory
            : "X",
        };
        if (!admin) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Server configuration is incomplete." },
              { status: 503, headers: getCorsHeaders(request) },
            ),
          };
        }
        const ins = await insertDictionaryEntry(admin, {
          userId: pUser.id,
          sourceLang,
          targetLang,
          originalText: pText,
          fingerprint,
          isPrivate,
          aiPayload: dictPayload,
        });
        if (!ins.ok) {
          log.error("translate_dictionary_insert_fail", ins.error);
          return {
            next: NextResponse.json(
              { ok: false, error: "Could not save analysis." },
              { status: 500, headers: getCorsHeaders(request) },
            ),
          };
        }
        recordId = ins.id;

        const term = normalizeTerm(pText);
        const sl = sourceLang;
        const tl = targetLang;
        const learner = dictionaryPayloadToLearnerAnalysis(dictPayload, {
          original: pText,
          targetLanguage: tl,
          sourceLanguage: sl,
        });

        if (refresh) {
          const v0Exists = await hasWordAnalysisV0(admin, term, sl, tl);
          if (v0Exists) {
            const maxV = await getMaxVersion(admin, term, sl, tl);
            const nextV = maxV + 1;
            await insertWordAnalysisRow(admin, {
              term,
              sourceLang: sl,
              targetLang: tl,
              meaningJson: learner,
              version: nextV,
              isPremium: true,
            });
          } else {
            await insertWordAnalysisRow(admin, {
              term,
              sourceLang: sl,
              targetLang: tl,
              meaningJson: learner,
              version: 0,
              isPremium: false,
            });
          }
        } else {
          await insertWordAnalysisRow(admin, {
            term,
            sourceLang: sl,
            targetLang: tl,
            meaningJson: learner,
            version: 0,
            isPremium: false,
          });
        }

        const v0 = await getWordAnalysisV0Row(admin, term, sl, tl);
        if (v0 && autoAddToLibrary) {
          const tr = await ensureUserTracksWordAnalysis(
            admin,
            pUser.id,
            v0.id,
            v0.sourceLang,
          );
          if (!tr.ok) {
            log.warn("translate_track_word_insert_fail", { message: tr.message });
          }
        }
        const vc = await incrementWordAnalysisViewCount(admin, term, sl, tl);
        if (!vc.ok) {
          log.warn("translate_word_analysis_view_count_fail", { message: vc.error });
        }

        const libraryTrackedEntryId = v0
          ? await getTrackedEntryIdForWordAnalysis(admin, pUser.id, v0.id)
          : null;

        responseBody = {
          ok: true,
          kind: "word",
          recordId,
          ...(v0
            ? {
                wordAnalysisId: v0.id,
                libraryTrackedEntryId,
              }
            : {}),
          sourceLang: displaySourceLang,
          targetLang: tl,
          isPrivate,
          data: dictPayload,
          fromCache: false,
        };
        break;
      }
      default:
        return {
          next: NextResponse.json(
            { ok: false, error: "Unsupported content type." },
            { status: 502, headers: getCorsHeaders(request) },
          ),
        };
    }

    const totalTokenCount = totalPromptTokens + totalCandidateTokens;
    const inputCostUsd =
      (totalPromptTokens / TOKENS_PER_MILLION) * inputPricePer1MUsd;
    const outputCostUsd =
      (totalCandidateTokens / TOKENS_PER_MILLION) * outputPricePer1MUsd;
    log.info("translate_pricing", {
      model: modelName,
      fromCache: false,
      pricingConfigured,
      promptTokenCount: totalPromptTokens,
      candidatesTokenCount: totalCandidateTokens,
      totalTokenCount,
      inputPricePer1MUsd,
      outputPricePer1MUsd,
      inputCostUsd,
      outputCostUsd,
      totalCostUsd: inputCostUsd + outputCostUsd,
    });
    log.info("translate_ok", {
      ms: Math.round(performance.now() - started),
      kind: responseBody.kind,
    });

    return { body: responseBody };
  } catch (e) {
    if ((e as Error)?.message === "parse") {
      return {
        next: NextResponse.json(
          { ok: false, error: "Could not parse the response." },
          { status: 502, headers: getCorsHeaders(request) },
        ),
      };
    }
    log.error("translate_gemini_fail", e);
    return {
      next: NextResponse.json(
        { ok: false, error: "Analysis service is unavailable." },
        { status: 502, headers: getCorsHeaders(request) },
      ),
    };
  }
  }

  const corsGemini = getCorsHeaders(request);
  if (translateNdjsonRequested) {
    return new Response(
      new ReadableStream({
        async start(controller) {
          const enc = new TextEncoder();
          const pushLine = (o: unknown) => {
            controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
          };
          try {
            const out = await executeTranslateGeminiPipeline(text, user, pushLine);
            if ("next" in out) {
              const r = out.next;
              const txt = await r.text();
              let parsed: unknown = { ok: false, error: "Bad response." };
              try {
                parsed = JSON.parse(txt) as unknown;
              } catch {
                parsed = { ok: false, error: txt.slice(0, 240) };
              }
              const body =
                typeof parsed === "object" &&
                parsed !== null &&
                !Array.isArray(parsed)
                  ? (parsed as Record<string, unknown>)
                  : { ok: false, error: String(parsed) };
              pushLine({ ...body, _httpStatus: r.status });
            } else {
              pushLine(out.body);
            }
          } catch (e) {
            log.error("translate_ndjson_stream_fail", e);
            pushLine({
              ok: false,
              error: "Stream failed.",
              _httpStatus: 502,
            });
          } finally {
            controller.close();
          }
        },
      }),
      {
        headers: {
          ...corsGemini,
          "Content-Type": "application/x-ndjson; charset=utf-8",
        },
      },
    );
  }

  const geminiOut = await executeTranslateGeminiPipeline(text, user, undefined);
  return "next" in geminiOut
    ? geminiOut.next
    : NextResponse.json(geminiOut.body, { headers: corsGemini });
}
