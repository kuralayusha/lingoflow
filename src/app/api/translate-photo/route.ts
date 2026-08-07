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
  wordPayloadToLearnerAnalysis,
} from "@/lib/dictionary-bridge";
import { isAllowedLanguage } from "@/lib/languages";
import {
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsWithEnsure,
  getTargetLanguage,
} from "@/lib/settings-service";
import {
  buildUnifiedTranslatePhotoDynamicPreamble,
  buildUnifiedTranslatePhotoPromptTemplate,
  buildUnifiedTranslatePhotoResponseSchema,
  buildUnifiedTranslatePhotoStaticInstruction,
  clampUdPartsPhrase,
  clampUdPartsSentence,
  extractAnalysisNested,
  extractExtractedSourceText,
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
  runMultiAgentTranslatePhoto,
} from "@/lib/translate-multi-agent";
import type { ParagraphAnalysisPayload } from "@/lib/translate-prompts/types";
import {
  buildSourceLangProbeOrder,
  rankingForClassifyPrompt,
} from "@/lib/translate-source-lang-ranking";
import {
  contentFingerprint,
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
  hasWordAnalysisV0,
  insertWordAnalysisRow,
  normalizeSourceLangCode,
  normalizeTerm,
  resolveSourceLangForStorage,
  selectionAllowsProfileSourceLock,
} from "@/lib/word-analysis-store";
import { GoogleGenAI } from "@google/genai";
import { thinkingConfigForGeminiModel } from "@/lib/gemini-thinking-config";
import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const MAX_TEXT_LEN = 50_000;
/** Inline image cap (base64 decoded). Gemini inline limit is much higher; keep ~6 MB to bound payload size. */
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const FALLBACK_LANG_CHAIN = ["en", "de", "tr", "fr", "es"];
const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function displayLangName(code: string): string {
  const c = code.trim().toLowerCase().slice(0, 8);
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(c) ?? c;
  } catch {
    return c;
  }
}

/**
 * Accepts either a data URL ("data:image/png;base64,...") or
 * a structured `{ mimeType, data }` object. Returns parsed parts or null.
 */
function parseImageInput(value: unknown): {
  mimeType: string;
  base64: string;
  bytes: number;
} | null {
  if (typeof value === "string") {
    const m = /^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
      value.trim(),
    );
    if (!m) return null;
    const mimeType = m[1]!.toLowerCase();
    const base64 = m[2]!;
    if (!ALLOWED_IMAGE_MIME.has(mimeType)) return null;
    const bytes = Math.floor((base64.length * 3) / 4);
    return { mimeType, base64, bytes };
  }
  if (typeof value === "object" && value !== null) {
    const o = value as Record<string, unknown>;
    const mimeType =
      typeof o.mimeType === "string" ? o.mimeType.toLowerCase() : "";
    const base64 = typeof o.data === "string" ? o.data : "";
    if (!ALLOWED_IMAGE_MIME.has(mimeType) || !base64) return null;
    const bytes = Math.floor((base64.length * 3) / 4);
    return { mimeType, base64, bytes };
  }
  return null;
}

async function handleTranslatePhotoOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

async function handleTranslatePhotoPost(request: Request) {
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

  const imgRaw =
    typeof body === "object" && body !== null && "image" in body
      ? (body as { image: unknown }).image
      : null;
  const image = parseImageInput(imgRaw);
  if (!image) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Image is required. Send `image` as a data URL (image/png, image/jpeg, or image/webp).",
      },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }
  if (image.bytes > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        error: `Image must be at most ${Math.floor(MAX_IMAGE_BYTES / (1024 * 1024))} MB.`,
      },
      { status: 413, headers: getCorsHeaders(request) },
    );
  }

  const acceptHdr = request.headers.get("accept")?.toLowerCase() ?? "";
  const translateNdjsonRequested = acceptHdr.includes("application/x-ndjson");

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
  const admin = getAdminClient();

  const statsRes = await fetchTranslateProfileStatsWithEnsure(supabase, user.id);
  const stats = statsRes.data;

  const probeOrder = buildSourceLangProbeOrder({
    sourceLangPercentage: stats?.source_lang_percentage,
    sourceLangMix: stats?.source_lang_mix,
    fallbackChain: FALLBACK_LANG_CHAIN,
  });

  const ai = new GoogleGenAI({ apiKey });
  let totalPromptTokens = 0;
  let totalCandidateTokens = 0;
  let totalThoughtTokens = 0;
  let hasThoughtTokens = false;
  let totalCachedPromptTokens = 0;
  let lastUsageSnapshot: GeminiUsageSnapshot | null = null;

  async function generatePhotoJsonOnce(promptParts: {
    staticParams: { targetLangCode: string; targetLangName: string };
    dynamicPreamble: string;
  }): Promise<{ parsed: unknown; usage: GeminiUsageSnapshot }> {
    const responseSchema = buildUnifiedTranslatePhotoResponseSchema();
    const thinkingConfig = thinkingConfigForGeminiModel(modelName);
    const inlinePrompt = [
      buildUnifiedTranslatePhotoStaticInstruction(promptParts.staticParams),
      "",
      promptParts.dynamicPreamble,
    ].join("\n");

    const imagePart = {
      inlineData: {
        mimeType: image!.mimeType,
        data: image!.base64,
      },
    };

    const cacheName = await getOrCreateContextCache(admin, ai, {
      model: modelName,
      mode: "photo",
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
              imagePart,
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
        contents: [
          {
            role: "user",
            parts: [imagePart],
          },
        ],
      });
    }

    let result;
    try {
      if (cacheName) {
        logAiPromptFull(promptParts.dynamicPreamble);
        try {
          result = await runCached(cacheName);
        } catch (err) {
          if (isContextCacheInvalidError(err)) {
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

  async function executePhotoGeminiPipeline(
    pUser: User,
    onProgress?: (payload: unknown) => void,
  ): Promise<{ next: NextResponse } | { body: Record<string, unknown> }> {
    try {
      const ranking = rankingForClassifyPrompt(
        stats?.source_lang_percentage,
        stats?.source_lang_mix,
      );
      const photoPromptInput = {
        targetLangCode: targetLang,
        sourceLangRanking: ranking,
        preferredSourceLang,
        targetLangName: displayLangName(targetLang),
      };

      let classified: ReturnType<typeof normalizeClassifyPayload>;
      let nested: unknown;
      let extractedText: string;
      let pipelineMode: "unified" | "multi_agent" = "unified";

      if (isTranslateMultiAgentEnabled()) {
        pipelineMode = "multi_agent";
        console.log(
          JSON.stringify({
            event: "translate_pipeline",
            mode: "multi_agent_photo",
            model: modelName,
          }),
        );
        const ma = await runMultiAgentTranslatePhoto({
          admin,
          ai,
          modelName,
          image: {
            mimeType: image!.mimeType,
            base64: image!.base64,
          },
          targetLangCode: targetLang,
          targetLangName: photoPromptInput.targetLangName,
          sourceLangRanking: ranking,
          preferredSourceLang,
          onClassified: (ev) => {
            const classifierSourceLang = normalizeSourceLangCode(ev.sourceLang);
            const displaySourceLangEarly =
              classifierSourceLang.length >= 2
                ? classifierSourceLang
                : classifierSourceLang;
            onProgress?.({
              ok: true,
              phase: "classified",
              sourceLang: displaySourceLangEarly,
              targetLang,
              kind: ev.kind,
              skills: ev.skills,
              pipeline: "multi_agent",
              ...(typeof ev.extractedText === "string"
                ? { extractedText: ev.extractedText }
                : {}),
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
          if (ma.error === "no_text_in_image" || ma.error === "invalid_selection") {
            return {
              next: NextResponse.json(
                {
                  ok: false,
                  error: "No readable text found in the selected region.",
                  code: "no_text_in_image",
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
        extractedText = (ma.extractedText ?? "").trim();
        if (extractedText.length === 0) {
          return {
            next: NextResponse.json(
              {
                ok: false,
                error: "No readable text found in the selected region.",
                code: "no_text_in_image",
              },
              { status: 422, headers: getCorsHeaders(request) },
            ),
          };
        }
        if (extractedText.length > MAX_TEXT_LEN) {
          return {
            next: NextResponse.json(
              {
                ok: false,
                error: `Extracted text must be at most ${MAX_TEXT_LEN} characters.`,
              },
              { status: 413, headers: getCorsHeaders(request) },
            ),
          };
        }
        logTranslateSelectedText(extractedText);
      } else {
        logAiPromptSkeleton(
          buildUnifiedTranslatePhotoPromptTemplate(photoPromptInput),
        );
        const unifiedRaw = await generatePhotoJsonOnce({
          staticParams: {
            targetLangCode: photoPromptInput.targetLangCode,
            targetLangName: photoPromptInput.targetLangName,
          },
          dynamicPreamble:
            buildUnifiedTranslatePhotoDynamicPreamble(photoPromptInput),
        });

        classified = normalizeClassifyPayload(unifiedRaw.parsed);
        if (!isClassifyResult(classified)) {
          return {
            next: NextResponse.json(
              { ok: false, error: "Invalid classification response." },
              { status: 502, headers: getCorsHeaders(request) },
            ),
          };
        }

        const extractedRaw = extractExtractedSourceText(unifiedRaw.parsed);
        extractedText = extractedRaw.trim();

        if (!classified.isValid || extractedText.length === 0) {
          return {
            next: NextResponse.json(
              {
                ok: false,
                error: "No readable text found in the selected region.",
                code: "no_text_in_image",
              },
              { status: 422, headers: getCorsHeaders(request) },
            ),
          };
        }

        if (extractedText.length > MAX_TEXT_LEN) {
          return {
            next: NextResponse.json(
              {
                ok: false,
                error: `Extracted text must be at most ${MAX_TEXT_LEN} characters.`,
              },
              { status: 413, headers: getCorsHeaders(request) },
            ),
          };
        }

        logTranslateSelectedText(extractedText);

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

      const pText = extractedText;
      const fingerprint = contentFingerprint(pText, targetLang);

      const classifierSourceLang = normalizeSourceLangCode(
        classified.source_lang,
      );
      let classifiedSourceLang = classifierSourceLang;
      if (preferredSourceLang && selectionAllowsProfileSourceLock(pText)) {
        classifiedSourceLang = preferredSourceLang;
      }
      const sourceLang = resolveSourceLangForStorage(
        pText,
        classifiedSourceLang,
        { preferredSource: preferredSourceLang },
      );
      const displaySourceLang =
        classifierSourceLang.length >= 2 ? classifierSourceLang : sourceLang;
      if (admin) {
        await incrementSourceLangUsage(admin, pUser.id, sourceLang);
      }

      const ct = classified.content_type;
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
          extractedText,
        });
      }

      const isPrivate = classified.isPrivate;
      // probeOrder reserved for future word-cache lookup parity with /api/translate
      void probeOrder;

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
            if (repaired) p = repaired;
          }
          if (!validateParagraphAgainstOriginal(pText, p)) {
            return {
              next: NextResponse.json(
                {
                  ok: false,
                  error:
                    "Paragraph segmentation did not match the extracted text.",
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
            extractedText,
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
            extractedText,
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
            extractedText,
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

          const v0 = await getWordAnalysisV0Row(admin, term, sl, tl);
          if (v0 && autoAddToLibrary) {
            await ensureUserTracksWordAnalysis(
              admin,
              pUser.id,
              v0.id,
              v0.sourceLang,
            );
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
            data: wordPayload,
            fromCache: false,
            extractedText,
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
      const resolvedModel = lastUsageSnapshot?.modelVersion ?? modelName;
      const thoughtTokenCount = hasThoughtTokens ? totalThoughtTokens : null;

      logAiUsageTotals({
        model: resolvedModel,
        kind: classified.content_type,
        sourceLang: displaySourceLang,
        targetLang,
        selectedText: extractedText,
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
              ? "/api/translate-photo?pipeline=multi_agent"
              : "/api/translate-photo",
          model: resolvedModel,
          kind: classified.content_type,
          sourceLang: displaySourceLang,
          targetLang,
          selectedText: extractedText,
          isFromImage: true,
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
            const out = await executePhotoGeminiPipeline(user, pushLine);
            if ("next" in out) {
              const r = out.next;
              const txt = await r.text();
              let parsed: unknown = { ok: false, error: "Bad response." };
              try {
                parsed = JSON.parse(txt) as unknown;
              } catch {
                parsed = { ok: false, error: txt.slice(0, 240) };
              }
              const responseBody =
                typeof parsed === "object" &&
                parsed !== null &&
                !Array.isArray(parsed)
                  ? (parsed as Record<string, unknown>)
                  : { ok: false, error: String(parsed) };
              pushLine({ ...responseBody, _httpStatus: r.status });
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

  const geminiOut = await executePhotoGeminiPipeline(user, undefined);
  return "next" in geminiOut
    ? geminiOut.next
    : NextResponse.json(geminiOut.body, { headers: corsGemini });
}

export const OPTIONS = withApiAccessLog(
  "/api/translate-photo",
  handleTranslatePhotoOptions,
);
export const POST = withApiAccessLog(
  "/api/translate-photo",
  handleTranslatePhotoPost,
);
