import {
  logAiGeminiGenerateContentError,
  logAiGeminiGenerateContentResult,
  logAiPromptFull,
  logAiPromptSkeleton,
  logAiResponseJsonParseFailure,
  logAiUsageTotals,
  logTranslateSelectedText,
  withApiAccessLog,
} from "@/lib/api-access-log";
import {
  calculateGeminiCost,
  extractUsageFromGeminiResult,
  insertAiTokenConsumption,
  resolveGeminiPricingFromEnv,
  type GeminiUsageSnapshot,
} from "@/lib/ai-token-consumption";
import { getCorsHeaders } from "@/lib/cors";
import {
  coerceWordAnalysisPayload,
  learnerJsonToUniversalWordContract,
  wordPayloadToLearnerAnalysis,
} from "@/lib/dictionary-bridge";
import { isAllowedLanguage } from "@/lib/languages";
import {
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsWithEnsure,
  getTargetLanguage,
} from "@/lib/settings-service";
import {
  buildUnifiedTranslateDynamicPreamble,
  buildUnifiedTranslatePromptTemplate,
  buildUnifiedTranslateResponseSchema,
  buildUnifiedTranslateStaticInstruction,
  clampUdPartsPhrase,
  clampUdPartsSentence,
  extractAnalysisNested,
  isClassifyResult,
  isParagraphAnalysisPayload,
  isPhraseAnalysisPayload,
  isSentenceAnalysisPayload,
  normalizeClassifyPayload,
  normalizeParagraphPayload,
  normalizePhrasePayload,
  normalizeSentencePayload,
  repairParagraphPayload,
  validateParagraphAgainstOriginal,
} from "@/lib/translate-prompts";
import {
  getOrCreateContextCache,
  invalidateContextCache,
  isContextCacheInvalidError,
} from "@/lib/gemini-context-cache";
import {
  isTranslateMultiAgentEnabled,
  runMultiAgentTranslate,
} from "@/lib/translate-multi-agent";
import type { ParagraphAnalysisPayload } from "@/lib/translate-prompts/types";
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
import { resolveRequestAuth } from "@/lib/supabase/server";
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
import type { Schema } from "@google/genai";
import { GoogleGenAI } from "@google/genai";
import { thinkingConfigForGeminiModel } from "@/lib/gemini-thinking-config";
import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const MAX_TEXT_LEN = 50000;
const FALLBACK_LANG_CHAIN = ["en", "de", "tr", "fr", "es"];

function displayLangName(code: string): string {
  const c = code.trim().toLowerCase().slice(0, 8);
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(c) ?? c;
  } catch {
    return c;
  }
}

async function handleTranslateOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

async function handleTranslatePost(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
  const {
    inputPricePer1MUsd,
    outputPricePer1MUsd,
    cachedInputPricePer1MUsd,
    pricingConfigured,
  } = resolveGeminiPricingFromEnv();

  if (!apiKey) {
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

  logTranslateSelectedText(text);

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
  } catch {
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
      if (hit.kind === "word") {
        const wordData = coerceWordAnalysisPayload(payload);
        if (wordData) {
        const term = normalizeTerm(text);
        const slHit = normalizeSourceLangCode(hit.sourceLang);
        /** Parmak izi kaydı dictionary satırından gelir; tek dildeki v0 araması başarısız olunca `wordAnalysisId` eksik kalıyordu (yer imi düğmesi yoktu). Global kelime önbelleği ile aynı çözümleme sırasını kullan. */
        let wordAnalysisId: string | null = null;
        let trackSourceLang = slHit;
        if (admin && term) {
          const waRow = await getWordAnalysisV0Row(admin, term, slHit, targetLang);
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
          await ensureUserTracksWordAnalysis(
            admin!,
            user.id,
            wordAnalysisId,
            trackSourceLang,
          );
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
            data: wordData,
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
        await ensureUserTracksWordAnalysis(
          admin,
          user.id,
          cachedRow.id,
          cachedRow.sourceLang,
        );
      }
      void incrementWordAnalysisViewCount(admin, term, cachedRow.sourceLang, targetLang);
      const dict = learnerJsonToUniversalWordContract(cachedRow.meaningJson);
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

  const ai = new GoogleGenAI({ apiKey });
  let totalPromptTokens = 0;
  let totalCandidateTokens = 0;
  let totalThoughtTokens = 0;
  let hasThoughtTokens = false;
  let totalCachedPromptTokens = 0;
  /** Son başarılı AI çağrısının metadata'sı — DB kaydı ve maliyet tablosu için. */
  let lastUsageSnapshot: GeminiUsageSnapshot | null = null;

  async function generateJsonOnce(
    _schemaLabel: string,
    responseSchema: Schema,
    promptParts: {
      staticParams: { targetLangCode: string; targetLangName: string };
      dynamicPreamble: string;
    },
    userText: string,
  ): Promise<{ parsed: unknown; usage: GeminiUsageSnapshot }> {
    const thinkingConfig = thinkingConfigForGeminiModel(modelName);
    const inlinePrompt = [
      buildUnifiedTranslateStaticInstruction(promptParts.staticParams),
      "",
      promptParts.dynamicPreamble,
    ].join("\n");

    const cacheName = await getOrCreateContextCache(admin, ai, {
      model: modelName,
      mode: "text",
      targetLangCode: promptParts.staticParams.targetLangCode,
      targetLangName: promptParts.staticParams.targetLangName,
    });

    async function runCached(cName: string) {
      return ai.models.generateContent({
        model: modelName,
        config: {
          cachedContent: cName,
          responseMimeType: "application/json",
          responseSchema,
          thinkingConfig,
        },
        contents: [
          {
            role: "user",
            parts: [
              { text: promptParts.dynamicPreamble },
              { text: userText },
            ],
          },
        ],
      });
    }

    async function runInline() {
      return ai.models.generateContent({
        model: modelName,
        config: {
          systemInstruction: [{ text: inlinePrompt }],
          responseMimeType: "application/json",
          responseSchema,
          thinkingConfig,
        },
        contents: [{ role: "user", parts: [{ text: userText }] }],
      });
    }

    let result;
    try {
      if (cacheName) {
        /** Cache hit path — log yalnız per-request preamble'ı gösterir (statik cache'de). */
        logAiPromptFull(promptParts.dynamicPreamble);
        try {
          result = await runCached(cacheName);
        } catch (err) {
          if (isContextCacheInvalidError(err)) {
            /** Google cache TTL'den önce düşmüş olabilir — state temizle ve inline retry. */
            await invalidateContextCache(admin, cacheName);
            logAiPromptFull(inlinePrompt);
            result = await runInline();
          } else {
            throw err;
          }
        }
      } else {
        logAiPromptFull(inlinePrompt);
        result = await runInline();
      }
    } catch (err) {
      logAiGeminiGenerateContentError(err);
      throw err;
    }
    const usage = extractUsageFromGeminiResult(result);
    totalPromptTokens += usage.promptTokenCount;
    totalCandidateTokens += usage.candidatesTokenCount;
    totalCachedPromptTokens += usage.cachedContentTokenCount;
    if (typeof usage.thoughtTokenCount === "number") {
      totalThoughtTokens += usage.thoughtTokenCount;
      hasThoughtTokens = true;
    }
    lastUsageSnapshot = usage;
    const out = logAiGeminiGenerateContentResult(result);
    let parsed: unknown;
    try {
      parsed = JSON.parse(out);
    } catch (e) {
      logAiResponseJsonParseFailure(out, e);
      throw new Error("parse");
    }
    return { parsed, usage };
  }

  async function executeTranslateGeminiPipeline(
    pText: string,
    pUser: User,
    onProgress?: (payload: unknown) => void,
  ): Promise<{ next: NextResponse } | { body: Record<string, unknown> }> {
  try {
    const ranking = rankingForClassifyPrompt(
      stats?.source_lang_percentage,
      stats?.source_lang_mix,
    );
    const targetLangName = displayLangName(targetLang);
    const parentSentenceTrimmed =
      parentSentence.trim().length > 0 ? parentSentence.trim() : "";

    let classified: ReturnType<typeof normalizeClassifyPayload>;
    let nested: unknown;
    let pipelineMode: "unified" | "multi_agent" = "unified";

    if (isTranslateMultiAgentEnabled()) {
      pipelineMode = "multi_agent";
      console.log(
        JSON.stringify({
          event: "translate_pipeline",
          mode: "multi_agent",
          model: modelName,
        }),
      );
      const ma = await runMultiAgentTranslate({
        admin,
        ai,
        modelName,
        text: pText,
        targetLangCode: targetLang,
        targetLangName,
        sourceLangRanking: ranking,
        preferredSourceLang,
        ...(parentSentenceTrimmed
          ? { parentSentence: parentSentenceTrimmed }
          : {}),
        onClassified: (ev) => {
          const classifierSourceLang = normalizeSourceLangCode(ev.sourceLang);
          const displaySourceLang =
            classifierSourceLang.length >= 2
              ? classifierSourceLang
              : classifierSourceLang;
          onProgress?.({
            ok: true,
            phase: "classified",
            sourceLang: displaySourceLang,
            targetLang,
            kind: ev.kind,
            skills: ev.skills,
            pipeline: "multi_agent",
          });
        },
        onProgress: (ev) => onProgress?.(ev),
      });
      totalPromptTokens += ma.usage?.promptTokenCount ?? 0;
      totalCandidateTokens += ma.usage?.candidatesTokenCount ?? 0;
      totalCachedPromptTokens += ma.usage?.cachedContentTokenCount ?? 0;
      if (ma.usage?.hasThoughtTokens) {
        totalThoughtTokens += ma.usage.thoughtTokenCount;
        hasThoughtTokens = true;
      }
      if (ma.usage?.last) lastUsageSnapshot = ma.usage.last;

      if (!ma.ok) {
        if (ma.error === "invalid_selection") {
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
        if (ma.error === "parse") {
          return {
            next: NextResponse.json(
              { ok: false, error: "Could not parse the response." },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }
        return {
          next: NextResponse.json(
            {
              ok: false,
              error:
                ma.error === "aggregate_failed"
                  ? "Invalid analysis response (skill aggregate failed)."
                  : ma.error === "invalid_chef"
                    ? "Invalid classification response."
                    : "Analysis service is unavailable.",
            },
            { status: 502, headers: getCorsHeaders(request) },
          ),
        };
      }
      classified = ma.classified;
      nested = ma.nested;
    } else {
      const unifiedInput = {
        targetLangCode: targetLang,
        sourceLangRanking: ranking,
        preferredSourceLang,
        targetLangName,
        ...(parentSentenceTrimmed
          ? { parentSentence: parentSentenceTrimmed }
          : {}),
      };
      logAiPromptSkeleton(buildUnifiedTranslatePromptTemplate(unifiedInput));
      const unifiedRaw = await generateJsonOnce(
        "unified",
        buildUnifiedTranslateResponseSchema(),
        {
          staticParams: {
            targetLangCode: unifiedInput.targetLangCode,
            targetLangName: unifiedInput.targetLangName,
          },
          dynamicPreamble: buildUnifiedTranslateDynamicPreamble(unifiedInput),
        },
        pText,
      );
      classified = normalizeClassifyPayload(unifiedRaw.parsed);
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

      nested = extractAnalysisNested(
        unifiedRaw.parsed,
        classified.content_type,
      );
      if (
        nested === undefined ||
        nested === null ||
        typeof nested !== "object"
      ) {
        return {
          next: NextResponse.json(
            {
              ok: false,
              error: "Invalid analysis response (missing nested payload).",
            },
            { status: 502, headers: getCorsHeaders(request) },
          ),
        };
      }
    }

    if (!isClassifyResult(classified)) {
      return {
        next: NextResponse.json(
          { ok: false, error: "Invalid classification response." },
          { status: 502, headers: getCorsHeaders(request) },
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
    /** Kaynak dil: yalnızca birleşik Gemini yanıtındaki sınıflandırma (+ profil kaynak kilidi); franc kullanılmaz */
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
    /** Multi-agent already streamed `classified` right after chef (before skills). */
    if (
      pipelineMode !== "multi_agent" &&
      (ct === "paragraph" ||
        ct === "sentence" ||
        ct === "phrase" ||
        ct === "word")
    ) {
      onProgress?.({
        ok: true,
        phase: "classified",
        sourceLang: displaySourceLang,
        targetLang,
        kind: ct,
      });
    }

    const isPrivate = classified.isPrivate;

    let recordId: string;
    let responseBody: Record<string, unknown>;

    switch (classified.content_type) {
      case "paragraph": {
        const pNorm = normalizeParagraphPayload(nested);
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
          }
        }
        if (!validateParagraphAgainstOriginal(pText, p)) {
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
        let p = normalizeSentencePayload(nested);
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
        let p = normalizePhrasePayload(nested);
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
        const wordPayload = coerceWordAnalysisPayload(nested);
        if (!wordPayload) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Invalid word analysis." },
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
        const ins = await insertDictionaryEntry(admin, {
          userId: pUser.id,
          sourceLang,
          targetLang,
          originalText: pText,
          fingerprint,
          isPrivate,
          aiPayload: wordPayload,
        });
        if (!ins.ok) {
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
        const learner = wordPayloadToLearnerAnalysis(wordPayload, {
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
          await ensureUserTracksWordAnalysis(
            admin,
            pUser.id,
            v0.id,
            v0.sourceLang,
          );
        }
        await incrementWordAnalysisViewCount(admin, term, sl, tl);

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
          data: wordPayload,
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
    const { inputCostUsd, cachedInputCostUsd, outputCostUsd, totalCostUsd } =
      calculateGeminiCost({
        promptTokenCount: totalPromptTokens,
        cachedContentTokenCount: totalCachedPromptTokens,
        candidatesTokenCount: totalCandidateTokens,
        inputPricePer1MUsd,
        cachedInputPricePer1MUsd,
        outputPricePer1MUsd,
      });
    /** Dinamik model: Gemini yanıtındaki modelVersion öncelikli; yoksa env. */
    const resolvedModel = lastUsageSnapshot?.modelVersion ?? modelName;
    const thoughtTokenCount = hasThoughtTokens ? totalThoughtTokens : null;

    logAiUsageTotals({
      model: resolvedModel,
      kind: classified.content_type,
      sourceLang: displaySourceLang,
      targetLang,
      selectedText: pText,
      fromCache: false,
      pricingConfigured,
      promptTokenCount: totalPromptTokens,
      candidatesTokenCount: totalCandidateTokens,
      totalTokenCount,
      thoughtTokenCount,
      cachedContentTokenCount: totalCachedPromptTokens,
      inputPricePer1MUsd,
      cachedInputPricePer1MUsd,
      outputPricePer1MUsd,
      inputCostUsd,
      cachedInputCostUsd,
      outputCostUsd,
      totalCostUsd,
      finishReason: lastUsageSnapshot?.finishReason ?? null,
    });

    if (admin) {
      await insertAiTokenConsumption(admin, {
        userId: pUser.id,
        apiPath:
          pipelineMode === "multi_agent"
            ? "/api/translate?pipeline=multi_agent"
            : "/api/translate",
        model: resolvedModel,
        kind: classified.content_type,
        sourceLang: displaySourceLang,
        targetLang,
        selectedText: pText,
        isFromImage: false,
        promptTokenCount: totalPromptTokens,
        candidatesTokenCount: totalCandidateTokens,
        totalTokenCount,
        thoughtTokenCount,
        cachedContentTokenCount: totalCachedPromptTokens,
        inputPricePer1MUsd,
        cachedInputPricePer1MUsd,
        outputPricePer1MUsd,
        inputCostUsd,
        cachedInputCostUsd,
        outputCostUsd,
        totalCostUsd,
        finishReason: lastUsageSnapshot?.finishReason ?? null,
        fromCache: false,
        rawUsageMetadata: lastUsageSnapshot?.rawUsageMetadata ?? null,
      });
    }

    if (pipelineMode === "multi_agent") {
      responseBody = { ...responseBody, pipeline: "multi_agent" };
    }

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
          } catch {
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

export const OPTIONS = withApiAccessLog(
  "/api/translate",
  handleTranslateOptions,
);
export const POST = withApiAccessLog("/api/translate", handleTranslatePost);
