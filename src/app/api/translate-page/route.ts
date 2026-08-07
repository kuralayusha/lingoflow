import {
  logAiGeminiGenerateContentError,
  logAiGeminiGenerateContentResult,
  logAiPromptFull,
  logAiResponseJsonParseFailure,
  logAiUsageTotals,
  withApiAccessLog,
} from "@/lib/api-access-log";
import {
  calculateGeminiCost,
  extractUsageFromGeminiResult,
  insertAiTokenConsumption,
  resolveGeminiPricingFromEnv,
} from "@/lib/ai-token-consumption";
import { getCorsHeaders } from "@/lib/cors";
import { thinkingConfigForGeminiModel } from "@/lib/gemini-thinking-config";
import { isAllowedLanguage } from "@/lib/languages";
import {
  fetchTranslateProfileRow,
  getTargetLanguage,
} from "@/lib/settings-service";
import { getAdminClient } from "@/lib/supabase/admin";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import {
  lookupPageSegmentTranslations,
  pageSegmentHash,
  pageUrlHash,
  upsertPageSegmentTranslations,
} from "@/lib/translate-page/cache";
import {
  logPageTranslateCacheLookup,
  logPageTranslateCacheUnavailable,
} from "@/lib/translate-page/log";
import {
  buildPageTranslateResponseSchema,
  buildPageTranslateStaticInstruction,
  buildPageTranslateUserPayload,
  normalizePageTranslations,
} from "@/lib/translate-page/prompt";
import { normalizeSourceLangCode } from "@/lib/word-analysis-store";
import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

const MAX_SENTENCES = 20;
const MAX_SENTENCE_LEN = 800;
const MAX_TOTAL_CHARS = 12000;

function displayLangName(code: string): string {
  const c = code.trim().toLowerCase().slice(0, 8);
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(c) ?? c;
  } catch {
    return c;
  }
}

async function handleOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

async function handlePost(request: Request) {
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

  const sentencesRaw =
    typeof body === "object" &&
    body !== null &&
    "sentences" in body &&
    Array.isArray((body as { sentences: unknown }).sentences)
      ? (body as { sentences: unknown[] }).sentences
      : null;

  if (!sentencesRaw || sentencesRaw.length === 0) {
    return NextResponse.json(
      { ok: false, error: "sentences array is required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (sentencesRaw.length > MAX_SENTENCES) {
    return NextResponse.json(
      {
        ok: false,
        error: `At most ${MAX_SENTENCES} sentences per request.`,
      },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const sentences: string[] = [];
  let totalChars = 0;
  for (const item of sentencesRaw) {
    if (typeof item !== "string") {
      return NextResponse.json(
        { ok: false, error: "Each sentence must be a string." },
        { status: 400, headers: getCorsHeaders(request) },
      );
    }
    const s = item.trim();
    if (!s) {
      return NextResponse.json(
        { ok: false, error: "Empty sentences are not allowed." },
        { status: 400, headers: getCorsHeaders(request) },
      );
    }
    if (s.length > MAX_SENTENCE_LEN) {
      return NextResponse.json(
        {
          ok: false,
          error: `Each sentence must be at most ${MAX_SENTENCE_LEN} characters.`,
        },
        { status: 400, headers: getCorsHeaders(request) },
      );
    }
    totalChars += s.length;
    sentences.push(s);
  }

  if (totalChars > MAX_TOTAL_CHARS) {
    return NextResponse.json(
      {
        ok: false,
        error: `Total sentence characters must be at most ${MAX_TOTAL_CHARS}.`,
      },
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
    "targetLang" in body &&
    typeof (body as { targetLang: unknown }).targetLang === "string"
      ? (body as { targetLang: string }).targetLang.trim()
      : typeof body === "object" &&
          body !== null &&
          "targetLanguage" in body &&
          typeof (body as { targetLanguage: unknown }).targetLanguage ===
            "string"
        ? (body as { targetLanguage: string }).targetLanguage.trim()
        : "";

  if (bodyTargetRaw !== "" && !isAllowedLanguage(bodyTargetRaw)) {
    return NextResponse.json(
      { ok: false, error: "Invalid target language." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const bodySourceRaw =
    typeof body === "object" &&
    body !== null &&
    "sourceLang" in body &&
    typeof (body as { sourceLang: unknown }).sourceLang === "string"
      ? (body as { sourceLang: string }).sourceLang.trim()
      : "";

  let targetLanguage: string;
  try {
    const { data: profile } = await fetchTranslateProfileRow(supabase, user.id);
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

  const targetLang = normalizeSourceLangCode(targetLanguage);
  const targetLangName = displayLangName(targetLang);
  const sourceLang =
    bodySourceRaw.length >= 2
      ? normalizeSourceLangCode(bodySourceRaw)
      : null;

  const bodyPageUrl =
    typeof body === "object" &&
    body !== null &&
    "pageUrl" in body &&
    typeof (body as { pageUrl: unknown }).pageUrl === "string"
      ? (body as { pageUrl: string }).pageUrl.trim()
      : "";
  const resolvedPageUrlHash =
    bodyPageUrl.length > 0 ? pageUrlHash(bodyPageUrl) : null;

  const segmentHashes = sentences.map((s) => pageSegmentHash(s));
  const translations: string[] = sentences.map(() => "");
  const missIndexes: number[] = [];
  const hitIndexes: number[] = [];

  const admin = getAdminClient();
  if (admin) {
    try {
      const cached = await lookupPageSegmentTranslations(
        admin,
        segmentHashes,
        targetLang,
      );
      for (let i = 0; i < sentences.length; i++) {
        const hit = cached.get(segmentHashes[i]!);
        if (hit) {
          translations[i] = hit;
          hitIndexes.push(i);
        } else {
          missIndexes.push(i);
        }
      }
      logPageTranslateCacheLookup({
        hits: hitIndexes.length,
        misses: missIndexes.length,
        total: sentences.length,
        targetLang,
        hitPreviews: hitIndexes.map((i) => ({
          segmentHash: segmentHashes[i]!,
          text: sentences[i]!,
        })),
        missPreviews: missIndexes.map((i) => ({
          segmentHash: segmentHashes[i]!,
          text: sentences[i]!,
        })),
      });
    } catch (err) {
      missIndexes.length = 0;
      hitIndexes.length = 0;
      for (let i = 0; i < sentences.length; i++) missIndexes.push(i);
      const reason =
        err instanceof Error ? err.message.slice(0, 120) : "lookup_failed";
      logPageTranslateCacheUnavailable(reason);
    }
  } else {
    for (let i = 0; i < sentences.length; i++) missIndexes.push(i);
    logPageTranslateCacheUnavailable("admin_client_unavailable");
  }

  const cacheHits = sentences.length - missIndexes.length;
  const allFromCache = missIndexes.length === 0;

  if (allFromCache) {
    logAiUsageTotals({
      model: "cache",
      kind: "sentence",
      sourceLang: sourceLang ?? "auto",
      targetLang,
      selectedText: sentences.slice(0, 3).join(" | ").slice(0, 200),
      fromCache: true,
      pricingConfigured,
      promptTokenCount: 0,
      candidatesTokenCount: 0,
      totalTokenCount: 0,
      thoughtTokenCount: null,
      cachedContentTokenCount: 0,
      inputPricePer1MUsd,
      cachedInputPricePer1MUsd,
      outputPricePer1MUsd,
      inputCostUsd: 0,
      cachedInputCostUsd: 0,
      outputCostUsd: 0,
      totalCostUsd: 0,
      finishReason: null,
    });

    return NextResponse.json(
      {
        ok: true,
        translations,
        targetLang,
        ...(sourceLang ? { sourceLang } : {}),
        cache: { hits: cacheHits, misses: 0 },
      },
      { headers: getCorsHeaders(request) },
    );
  }

  const missSentences = missIndexes.map((i) => sentences[i]!);

  const staticInstruction = buildPageTranslateStaticInstruction({
    targetLangCode: targetLang,
    targetLangName,
  });
  const userPayload = buildPageTranslateUserPayload({
    sentences: missSentences,
    sourceLang,
  });
  const responseSchema = buildPageTranslateResponseSchema();
  const thinkingConfig = thinkingConfigForGeminiModel(modelName);

  const ai = new GoogleGenAI({ apiKey });
  const fullPrompt = `${staticInstruction}\n\n${userPayload}`;
  logAiPromptFull(fullPrompt);

  let result: unknown;
  try {
    result = await ai.models.generateContent({
      model: modelName,
      config: {
        systemInstruction: [{ text: staticInstruction }],
        responseMimeType: "application/json",
        responseSchema,
        thinkingConfig,
      },
      contents: [{ role: "user", parts: [{ text: userPayload }] }],
    });
  } catch (err) {
    logAiGeminiGenerateContentError(err);
    return NextResponse.json(
      { ok: false, error: "Translation model request failed." },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }

  const responseText = logAiGeminiGenerateContentResult(result);
  const usage = extractUsageFromGeminiResult(result);

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(responseText) as unknown;
  } catch (err) {
    logAiResponseJsonParseFailure(responseText, err);
    return NextResponse.json(
      { ok: false, error: "Could not parse translation response." },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }

  const missTranslations = normalizePageTranslations(
    parsed,
    missSentences.length,
    missSentences,
  );

  for (let j = 0; j < missIndexes.length; j++) {
    translations[missIndexes[j]!] = missTranslations[j]!;
  }

  if (admin) {
    try {
      await upsertPageSegmentTranslations(
        admin,
        missIndexes.map((i, j) => ({
          segmentHash: segmentHashes[i]!,
          sourceText: sentences[i]!,
          translation: missTranslations[j]!,
          targetLang,
          sourceLang,
          pageUrlHash: resolvedPageUrlHash,
        })),
      );
    } catch {
      /* best-effort cache write */
    }
  }

  const {
    inputCostUsd,
    cachedInputCostUsd,
    outputCostUsd,
    totalCostUsd,
  } = calculateGeminiCost({
    promptTokenCount: usage.promptTokenCount,
    cachedContentTokenCount: usage.cachedContentTokenCount,
    candidatesTokenCount: usage.candidatesTokenCount,
    inputPricePer1MUsd,
    cachedInputPricePer1MUsd,
    outputPricePer1MUsd,
  });

  const resolvedModel = usage.modelVersion ?? modelName;
  logAiUsageTotals({
    model: resolvedModel,
    kind: "sentence",
    sourceLang: sourceLang ?? "auto",
    targetLang,
    selectedText: sentences.slice(0, 3).join(" | ").slice(0, 200),
    fromCache: cacheHits > 0,
    pricingConfigured,
    promptTokenCount: usage.promptTokenCount,
    candidatesTokenCount: usage.candidatesTokenCount,
    totalTokenCount: usage.totalTokenCount,
    thoughtTokenCount: usage.thoughtTokenCount,
    cachedContentTokenCount: usage.cachedContentTokenCount,
    inputPricePer1MUsd,
    cachedInputPricePer1MUsd,
    outputPricePer1MUsd,
    inputCostUsd,
    cachedInputCostUsd,
    outputCostUsd,
    totalCostUsd,
    finishReason: usage.finishReason,
  });

  if (admin) {
    await insertAiTokenConsumption(admin, {
      userId: user.id,
      apiPath: "/api/translate-page",
      model: resolvedModel,
      kind: "sentence",
      sourceLang: sourceLang ?? "auto",
      targetLang,
      selectedText: sentences.slice(0, 5).join("\n").slice(0, 500),
      isFromImage: false,
      promptTokenCount: usage.promptTokenCount,
      candidatesTokenCount: usage.candidatesTokenCount,
      totalTokenCount: usage.totalTokenCount,
      thoughtTokenCount: usage.thoughtTokenCount,
      cachedContentTokenCount: usage.cachedContentTokenCount,
      inputPricePer1MUsd,
      cachedInputPricePer1MUsd,
      outputPricePer1MUsd,
      inputCostUsd,
      cachedInputCostUsd,
      outputCostUsd,
      totalCostUsd,
      finishReason: usage.finishReason,
      fromCache: false,
      rawUsageMetadata: usage.rawUsageMetadata,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      translations,
      targetLang,
      ...(sourceLang ? { sourceLang } : {}),
      cache: { hits: cacheHits, misses: missIndexes.length },
    },
    { headers: getCorsHeaders(request) },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/translate-page",
  handleOptions,
);
export const POST = withApiAccessLog("/api/translate-page", handlePost);
