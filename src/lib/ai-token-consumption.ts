import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Gemini fiyatlandırması her zaman $/1M token üzerinden verilir; hesaplamada
 * tek doğruluk noktası olarak bu sabiti kullan. Env'e taşımıyoruz: Google
 * resmi fiyat birimi sabit, değişkenleştirmek yanlış hesap riski doğurur.
 */
export const TOKENS_PER_MILLION = 1_000_000;

/** Gemini usageMetadata + yanıt metadata kesiti (yalnız kullanımımıza giren alanlar). */
export type GeminiUsageSnapshot = {
  promptTokenCount: number;
  candidatesTokenCount: number;
  totalTokenCount: number;
  thoughtTokenCount: number | null;
  /** Context caching: input tokenlarının kaç tanesi cache'den geldi (implicit veya explicit). */
  cachedContentTokenCount: number;
  modelVersion: string | null;
  finishReason: string | null;
  rawUsageMetadata: Record<string, unknown> | null;
};

function toInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    return 0;
  return Math.floor(value);
}

function toOptionalInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    return null;
  return Math.floor(value);
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Gemini generateContent sonucundan token/maliyet için kullanılabilir alanları çıkarır. */
export function extractUsageFromGeminiResult(
  result: unknown,
): GeminiUsageSnapshot {
  if (typeof result !== "object" || result === null) {
    return {
      promptTokenCount: 0,
      candidatesTokenCount: 0,
      totalTokenCount: 0,
      thoughtTokenCount: null,
      cachedContentTokenCount: 0,
      modelVersion: null,
      finishReason: null,
      rawUsageMetadata: null,
    };
  }

  /** Yeni SDK'de yanıt doğrudan result; eski SDK'de result.response altında. */
  const inner = (result as { response?: unknown }).response;
  const resp: Record<string, unknown> =
    typeof inner === "object" && inner !== null
      ? (inner as Record<string, unknown>)
      : (result as Record<string, unknown>);

  const usage = (resp.usageMetadata ?? {}) as Record<string, unknown>;
  const rawUsageMetadata =
    typeof resp.usageMetadata === "object" && resp.usageMetadata !== null
      ? (resp.usageMetadata as Record<string, unknown>)
      : null;

  const candidates = Array.isArray(resp.candidates) ? resp.candidates : [];
  const firstCandidate =
    typeof candidates[0] === "object" && candidates[0] !== null
      ? (candidates[0] as Record<string, unknown>)
      : null;
  const finishReason = toOptionalString(firstCandidate?.finishReason);

  return {
    promptTokenCount: toInt(usage.promptTokenCount),
    candidatesTokenCount: toInt(usage.candidatesTokenCount),
    totalTokenCount: toInt(usage.totalTokenCount),
    /** Gemini bazı sürümlerde `thoughtsTokenCount`, bazılarında `thoughtTokenCount` döndürür. */
    thoughtTokenCount:
      toOptionalInt(usage.thoughtsTokenCount) ??
      toOptionalInt(usage.thoughtTokenCount),
    cachedContentTokenCount: toInt(usage.cachedContentTokenCount),
    modelVersion: toOptionalString(resp.modelVersion),
    finishReason,
    rawUsageMetadata,
  };
}

export type AiTokenConsumptionInsert = {
  userId: string;
  apiPath: string;
  model: string;
  kind: "word" | "sentence" | "phrase" | "paragraph" | null;
  sourceLang: string | null;
  targetLang: string | null;
  selectedText: string;
  isFromImage: boolean;
  promptTokenCount: number;
  candidatesTokenCount: number;
  totalTokenCount: number;
  thoughtTokenCount: number | null;
  cachedContentTokenCount: number;
  inputPricePer1MUsd: number;
  cachedInputPricePer1MUsd: number;
  outputPricePer1MUsd: number;
  inputCostUsd: number;
  cachedInputCostUsd: number;
  outputCostUsd: number;
  totalCostUsd: number;
  finishReason: string | null;
  fromCache: boolean;
  rawUsageMetadata: Record<string, unknown> | null;
};

/**
 * translate_ai_token_consumption_log tablosuna tek kayıt ekler. Best-effort:
 * başarısız olursa console.warn yazar, istisna fırlatmaz (ana akışı bozmaz).
 */
export async function insertAiTokenConsumption(
  admin: SupabaseClient,
  payload: AiTokenConsumptionInsert,
): Promise<void> {
  try {
    const { error } = await admin
      .from("translate_ai_token_consumption_log")
      .insert({
        user_id: payload.userId,
        api_path: payload.apiPath,
        model: payload.model,
        kind: payload.kind,
        source_lang: payload.sourceLang,
        target_lang: payload.targetLang,
        selected_text: payload.selectedText,
        is_from_image: payload.isFromImage,
        prompt_token_count: payload.promptTokenCount,
        candidates_token_count: payload.candidatesTokenCount,
        total_token_count: payload.totalTokenCount,
        thought_token_count: payload.thoughtTokenCount,
        cached_content_token_count: payload.cachedContentTokenCount,
        input_price_per_1m_usd: payload.inputPricePer1MUsd,
        cached_input_price_per_1m_usd: payload.cachedInputPricePer1MUsd,
        output_price_per_1m_usd: payload.outputPricePer1MUsd,
        input_cost_usd: payload.inputCostUsd,
        cached_input_cost_usd: payload.cachedInputCostUsd,
        output_cost_usd: payload.outputCostUsd,
        total_cost_usd: payload.totalCostUsd,
        finish_reason: payload.finishReason,
        from_cache: payload.fromCache,
        raw_usage_metadata: payload.rawUsageMetadata,
      });
    if (error) {
      console.warn(
        `[translate_ai_token_consumption_log] insert failed: ${error.message}`,
      );
    }
  } catch (err) {
    console.warn(
      `[translate_ai_token_consumption_log] insert threw: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
}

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

export type GeminiPricingResolution = {
  inputPricePer1MUsd: number;
  outputPricePer1MUsd: number;
  cachedInputPricePer1MUsd: number;
  /** Input ve output fiyatları env'de geçerli olarak tanımlıysa true. */
  pricingConfigured: boolean;
};

/**
 * Env'den Gemini fiyatlarını tek noktadan çözer. Cached fiyat env'de yoksa
 * full input fiyatının %25'ine düşer (Google'ın context caching resmi indirim oranı).
 */
export function resolveGeminiPricingFromEnv(): GeminiPricingResolution {
  const inputPrice = parsePricePer1M(process.env.GEMINI_INPUT_PRICE_PER_1M_USD);
  const outputPrice = parsePricePer1M(
    process.env.GEMINI_OUTPUT_PRICE_PER_1M_USD,
  );
  const cachedInputPrice = parsePricePer1M(
    process.env.GEMINI_CACHED_INPUT_PRICE_PER_1M_USD,
  );
  const inputPricePer1MUsd = inputPrice.value;
  const outputPricePer1MUsd = outputPrice.value;
  const cachedInputPricePer1MUsd = cachedInputPrice.valid
    ? cachedInputPrice.value
    : inputPricePer1MUsd * 0.25;
  return {
    inputPricePer1MUsd,
    outputPricePer1MUsd,
    cachedInputPricePer1MUsd,
    pricingConfigured: inputPrice.valid && outputPrice.valid,
  };
}

export type GeminiCostInput = {
  /** Gemini usageMetadata.promptTokenCount (cache dahil toplam input). */
  promptTokenCount: number;
  /** Gemini usageMetadata.cachedContentTokenCount (cache'den gelen kısım). */
  cachedContentTokenCount: number;
  /** Modelin ürettiği yanıt tokenları (candidatesTokenCount). */
  candidatesTokenCount: number;
  inputPricePer1MUsd: number;
  cachedInputPricePer1MUsd: number;
  outputPricePer1MUsd: number;
};

export type GeminiCostBreakdown = {
  uncachedPromptTokens: number;
  inputCostUsd: number;
  cachedInputCostUsd: number;
  outputCostUsd: number;
  totalCostUsd: number;
};

/**
 * Gemini maliyetini standart formülle hesaplar. Kural:
 *   - uncached = promptTokenCount - cachedContentTokenCount
 *   - total = uncached*input + cached*cachedInput + output*output   (hepsi /1M)
 * Storage maliyeti dahil EDİLMEZ (0 kabul edilir).
 * Toplam input tokenı ayrıca faturalandırılmaz; sadece kırılım kullanılır.
 */
export function calculateGeminiCost(
  input: GeminiCostInput,
): GeminiCostBreakdown {
  const uncachedPromptTokens = Math.max(
    0,
    input.promptTokenCount - input.cachedContentTokenCount,
  );
  const inputCostUsd =
    (uncachedPromptTokens / TOKENS_PER_MILLION) * input.inputPricePer1MUsd;
  const cachedInputCostUsd =
    (input.cachedContentTokenCount / TOKENS_PER_MILLION) *
    input.cachedInputPricePer1MUsd;
  const outputCostUsd =
    (input.candidatesTokenCount / TOKENS_PER_MILLION) *
    input.outputPricePer1MUsd;
  const totalCostUsd = inputCostUsd + cachedInputCostUsd + outputCostUsd;
  return {
    uncachedPromptTokens,
    inputCostUsd,
    cachedInputCostUsd,
    outputCostUsd,
    totalCostUsd,
  };
}
