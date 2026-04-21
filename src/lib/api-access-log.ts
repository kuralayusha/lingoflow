/**
 * Sunucu konsolunda yalnızca bu modülün ürettiği satırları hedefliyoruz:
 * - /api route giriş/çıkış + süre
 * - /api/translate için seçili metin, tam AI prompt, Gemini ham yanıtı (JSON), token maliyeti
 */

function logLine(payload: Record<string, unknown>): void {
  console.log(JSON.stringify(payload));
}

type PrettyBody = { body: string; wasJson: boolean };

/** Metin tamamı geçerli JSON ise güzel biçimli döndürür; değilse olduğu gibi. */
function prettyBody(text: string): PrettyBody {
  const trimmed = text.trim();
  if (!trimmed) return { body: text, wasJson: false };
  let candidate = trimmed;
  if (candidate.startsWith("```")) {
    const lines = candidate.split("\n");
    if (lines[0]?.startsWith("```")) {
      lines.shift();
      while (
        lines.length > 0 &&
        lines[lines.length - 1]?.replace(/\s/g, "") === "```"
      ) {
        lines.pop();
      }
      candidate = lines.join("\n").trim();
    }
  }
  try {
    const parsed: unknown = JSON.parse(candidate);
    return { body: JSON.stringify(parsed, null, 2), wasJson: true };
  } catch {
    return { body: text, wasJson: false };
  }
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(2)}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem.toFixed(2)}s`;
}

export function withApiAccessLog<A extends unknown[]>(
  apiPath: string,
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    const req = args[0];
    const method = req instanceof Request ? req.method : "UNKNOWN";
    const t0 = performance.now();
    logLine({ msg: "api_request", apiPath, method });
    try {
      const res = await handler(...args);
      const ms = performance.now() - t0;
      logLine({
        msg: "api_response",
        apiPath,
        method,
        status: res.status,
        durationMs: Math.round(ms),
        duration: formatDurationMs(ms),
      });
      return res;
    } catch (err) {
      const ms = performance.now() - t0;
      logLine({
        msg: "api_response",
        apiPath,
        method,
        status: "thrown",
        durationMs: Math.round(ms),
        duration: formatDurationMs(ms),
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  };
}

export function logTranslateSelectedText(text: string): void {
  logLine({ msg: "translate_selected_text", text });
}

export function logAiPromptFull(prompt: string): void {
  const { body, wasJson } = prettyBody(prompt);
  logLine({
    msg: "ai_prompt_full",
    charLength: prompt.length,
    format: wasJson ? "json" : "text",
  });
  console.log(body);
}

/** @google/genai GenerateContent yanıtı (yalnızca log için alan seçimi). */
type GeminiResponseLike = {
  candidates?: unknown;
  usageMetadata?: unknown;
  promptFeedback?: unknown;
  modelVersion?: unknown;
  /**
   * Eski SDK'de fonksiyondu; yeni SDK'de getter property (`string | undefined`).
   * İki biçimi de destekle.
   */
  text?: string | (() => string);
};

function geminiResponseStructural(resp: GeminiResponseLike): Record<string, unknown> {
  const { candidates, usageMetadata, promptFeedback, modelVersion } = resp;
  return { candidates, usageMetadata, promptFeedback, modelVersion };
}

function readResponseText(resp: GeminiResponseLike): {
  text?: string;
  textCallError?: Record<string, unknown>;
  thrown?: unknown;
} {
  if (typeof resp.text === "string") {
    return { text: resp.text };
  }
  if (typeof resp.text === "function") {
    try {
      return { text: resp.text() };
    } catch (te) {
      return { textCallError: serializeAiSdkError(te), thrown: te };
    }
  }
  return { text: "" };
}

/** İç içe (ör. ApiError.response) loglama: text okuması hata verirse yakalar, yeniden fırlatmaz. */
function serializeGeminiResponseSnapshotForNestedError(resp: GeminiResponseLike): Record<string, unknown> {
  const { text, textCallError } = readResponseText(resp);
  return {
    ...geminiResponseStructural(resp),
    text,
    textCallError,
  };
}

/** @google/genai ve ağ hatalarını tek JSON nesnesine indirger (konsola yapıştırılabilir). */
export function serializeAiSdkError(err: unknown): Record<string, unknown> {
  if (err === null || err === undefined) {
    return { kind: "empty", value: String(err) };
  }
  if (typeof err !== "object") {
    return { kind: "non_object", value: String(err) };
  }
  const e = err as Record<string, unknown> & {
    name?: string;
    message?: string;
    stack?: string;
    status?: number;
    statusText?: string;
    errorDetails?: unknown;
    response?: unknown;
  };
  if (typeof e.status === "number") {
    return {
      kind: "GoogleGenAIFetchError",
      name: e.name ?? "Error",
      message: e.message,
      status: e.status,
      statusText: e.statusText,
      errorDetails: e.errorDetails,
      stack: e.stack,
    };
  }
  if (e.response !== undefined && typeof e.response === "object" && e.response !== null) {
    return {
      kind: "GoogleGenAIResponseError",
      name: e.name ?? "Error",
      message: e.message,
      stack: e.stack,
      response: serializeGeminiResponseSnapshotForNestedError(
        e.response as GeminiResponseLike,
      ),
    };
  }
  if (err instanceof Error) {
    return {
      kind: err.name,
      message: err.message,
      stack: err.stack,
    };
  }
  return { kind: "unknown_object", stringified: JSON.stringify(err) };
}

/**
 * generateContent() başarılı döndüğünde model yanıtının tamamını tek JSON satırı olarak yazar.
 * Yeni @google/genai SDK'sinde `result` doğrudan `GenerateContentResponse`; `.text`
 * bir getter property'dir. Eski (`result.response.text()`) biçimi de destekleriz.
 * @returns Birleşik metin (model çıktısı)
 */
export function logAiGeminiGenerateContentResult(result: unknown): string {
  const resp = extractResponseLike(result);
  const { text, textCallError, thrown } = readResponseText(resp);
  logLine({
    msg: "ai_generate_content_raw",
    ok: true,
    response: {
      ...geminiResponseStructural(resp),
      text,
      textCallError,
    },
  });
  if (thrown !== undefined) {
    throw thrown;
  }
  return text ?? "";
}

function extractResponseLike(result: unknown): GeminiResponseLike {
  if (typeof result !== "object" || result === null) {
    return {} as GeminiResponseLike;
  }
  const r = result as { response?: unknown } & GeminiResponseLike;
  /** Eski SDK: { response: GenerateContentResult }. Yeni SDK: yanıtın kendisi. */
  if (r.response && typeof r.response === "object") {
    return r.response as GeminiResponseLike;
  }
  return r;
}

/** generateContent() istisna fırlattığında (HTTP / ağ / SDK). */
export function logAiGeminiGenerateContentError(err: unknown): void {
  logLine({
    msg: "ai_generate_content_raw",
    ok: false,
    error: serializeAiSdkError(err),
  });
}

/** Model metni döndü ama JSON.parse başarısız. */
export function logAiResponseJsonParseFailure(rawText: string, err: unknown): void {
  logLine({
    msg: "ai_response_json_parse_error",
    rawText,
    error: serializeAiSdkError(err),
  });
}

export function logAiUsageTotals(meta: Record<string, unknown>): void {
  console.log(JSON.stringify({ msg: "ai_usage_total", ...meta }, null, 2));
}
