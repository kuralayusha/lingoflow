import {
  logAiGeminiGenerateContentError,
  logAiGeminiGenerateContentResult,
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
import { getAdminClient } from "@/lib/supabase/admin";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import {
  getCachedTts,
  getOrCreateInflight,
  setCachedTts,
  ttsCacheKey,
} from "@/lib/tts/memory-cache";
import { pcmToWavBuffer, sampleRateFromAudioMime } from "@/lib/tts/pcm-wav";
import { GoogleGenAI, Modality } from "@google/genai";
import { NextResponse } from "next/server";

const MAX_TEXT_LEN = 2000;
const DEFAULT_TTS_MODEL = "gemini-2.5-flash-preview-tts";
const DEFAULT_VOICE = "Kore";

/** Simple per-user sliding window (MVP; process-local). */
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const rateBuckets = new Map<string, number[]>();

function allowRate(userId: string): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(userId) ?? [];
  const kept = prev.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (kept.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(userId, kept);
    return false;
  }
  kept.push(now);
  rateBuckets.set(userId, kept);
  return true;
}

function normalizeLang(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const c = raw.trim().toLowerCase().slice(0, 8);
  if (c.length < 2) return null;
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i.test(c)) return null;
  return c;
}

function extractInlineAudio(
  result: unknown,
): { dataB64: string; mimeType: string } | null {
  if (typeof result !== "object" || result === null) return null;
  const candidates = (result as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0];
  if (typeof first !== "object" || first === null) return null;
  const content = (first as { content?: unknown }).content;
  if (typeof content !== "object" || content === null) return null;
  const parts = (content as { parts?: unknown }).parts;
  if (!Array.isArray(parts)) return null;
  for (const part of parts) {
    if (typeof part !== "object" || part === null) continue;
    const inline = (part as { inlineData?: unknown }).inlineData;
    if (typeof inline !== "object" || inline === null) continue;
    const data = (inline as { data?: unknown }).data;
    const mimeType = (inline as { mimeType?: unknown }).mimeType;
    if (typeof data === "string" && data.length > 0) {
      return {
        dataB64: data,
        mimeType: typeof mimeType === "string" ? mimeType : "audio/L16",
      };
    }
  }
  return null;
}

async function handleTtsOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

async function handleTtsPost(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelName =
    process.env.GEMINI_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
  const voiceName =
    process.env.GEMINI_TTS_VOICE?.trim() || DEFAULT_VOICE;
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
      : "";

  const lang = normalizeLang(
    typeof body === "object" && body !== null && "lang" in body
      ? (body as { lang: unknown }).lang
      : null,
  );

  if (!text) {
    return NextResponse.json(
      { ok: false, error: "Text is required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (text.length > MAX_TEXT_LEN) {
    return NextResponse.json(
      {
        ok: false,
        error: `Text must be at most ${MAX_TEXT_LEN} characters.`,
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

  const { user } = auth;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Please sign in to use text-to-speech." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  if (!allowRate(user.id)) {
    return NextResponse.json(
      { ok: false, error: "Too many TTS requests. Please wait a moment." },
      { status: 429, headers: getCorsHeaders(request) },
    );
  }

  const cacheLang = lang ?? "und";
  const key = ttsCacheKey(text, cacheLang, voiceName);
  const cached = getCachedTts(key);
  if (cached) {
    return new NextResponse(new Uint8Array(cached.wav), {
      status: 200,
      headers: {
        ...getCorsHeaders(request),
        "Content-Type": cached.mime,
        "Cache-Control": "private, max-age=300",
        "X-TTS-Cache": "HIT",
      },
    });
  }

  try {
    const { wav, mime } = await getOrCreateInflight(key, async () => {
      const again = getCachedTts(key);
      if (again) return again;

      const ai = new GoogleGenAI({ apiKey });
      const prompt = lang
        ? `Read the following text aloud clearly and naturally (${lang}):\n${text}`
        : `Read the following text aloud clearly and naturally:\n${text}`;

      let result: unknown;
      try {
        result = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              ...(lang ? { languageCode: lang } : {}),
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
      } catch (err) {
        logAiGeminiGenerateContentError(err);
        throw err;
      }

      logAiGeminiGenerateContentResult(result);
      const usage = extractUsageFromGeminiResult(result);
      const costs = calculateGeminiCost({
        promptTokenCount: usage.promptTokenCount,
        cachedContentTokenCount: usage.cachedContentTokenCount,
        candidatesTokenCount: usage.candidatesTokenCount,
        inputPricePer1MUsd,
        cachedInputPricePer1MUsd,
        outputPricePer1MUsd,
      });
      logAiUsageTotals({
        model: usage.modelVersion ?? modelName,
        kind: null,
        sourceLang: lang,
        targetLang: null,
        selectedText: text,
        fromCache: false,
        pricingConfigured,
        promptTokenCount: usage.promptTokenCount,
        candidatesTokenCount: usage.candidatesTokenCount,
        totalTokenCount: usage.totalTokenCount,
        thoughtTokenCount: usage.thoughtTokenCount,
        cachedContentTokenCount: usage.cachedContentTokenCount,
        inputPricePer1MUsd,
        cachedInputPricePer1MUsd,
        outputPricePer1MUsd,
        inputCostUsd: costs.inputCostUsd,
        cachedInputCostUsd: costs.cachedInputCostUsd,
        outputCostUsd: costs.outputCostUsd,
        totalCostUsd: costs.totalCostUsd,
        finishReason: usage.finishReason,
      });

      try {
        const admin = getAdminClient();
        if (admin) {
          await insertAiTokenConsumption(admin, {
            userId: user.id,
            apiPath: "/api/tts",
            model: usage.modelVersion ?? modelName,
            kind: null,
            sourceLang:
              lang && lang.length >= 2 && lang.length <= 8 ? lang : null,
            targetLang: null,
            selectedText: text.slice(0, 500),
            isFromImage: false,
            promptTokenCount: usage.promptTokenCount,
            candidatesTokenCount: usage.candidatesTokenCount,
            totalTokenCount: usage.totalTokenCount,
            thoughtTokenCount: usage.thoughtTokenCount,
            cachedContentTokenCount: usage.cachedContentTokenCount,
            inputPricePer1MUsd,
            cachedInputPricePer1MUsd,
            outputPricePer1MUsd,
            inputCostUsd: costs.inputCostUsd,
            cachedInputCostUsd: costs.cachedInputCostUsd,
            outputCostUsd: costs.outputCostUsd,
            totalCostUsd: costs.totalCostUsd,
            finishReason: usage.finishReason,
            fromCache: false,
            rawUsageMetadata: usage.rawUsageMetadata,
          });
        }
      } catch {
        /* best-effort */
      }

      const audio = extractInlineAudio(result);
      if (!audio) {
        throw new Error("TTS response contained no audio data.");
      }

      const pcm = Buffer.from(audio.dataB64, "base64");
      const rate = sampleRateFromAudioMime(audio.mimeType);
      const wavBuf = pcmToWavBuffer(pcm, { sampleRate: rate });
      const outMime = "audio/wav";
      setCachedTts(key, wavBuf, outMime);
      return { wav: wavBuf, mime: outMime };
    });

    return new NextResponse(new Uint8Array(wav), {
      status: 200,
      headers: {
        ...getCorsHeaders(request),
        "Content-Type": mime,
        "Cache-Control": "private, max-age=300",
        "X-TTS-Cache": "MISS",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Text-to-speech failed.";
    return NextResponse.json(
      {
        ok: false,
        error: message,
        /** Client may fall back to Web Speech API when Gemini TTS fails. */
        fallback: "web_speech",
      },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }
}

export const OPTIONS = withApiAccessLog("/api/tts", handleTtsOptions);
export const POST = withApiAccessLog("/api/tts", handleTtsPost);
