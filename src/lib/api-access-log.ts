/**
 * Sunucu konsol logları — tek çağrıda çok-satırlı bloklar, emoji başlıklı gruplar.
 * Her blok `console.log` ile tek seferde gider ki Next.js'in kendi satırları araya girmesin.
 *
 * Gruplar:
 *   🚀 API REQUEST   — istek girişi
 *   📝 SELECTED TEXT — kullanıcı seçimi / görüntüden çıkarılan metin
 *   📋 AI PROMPT SKELETON — dinamik alanlar `{placeholder}` (gerçek istek değerleri değil)
 *   🧠 AI PROMPT     — tam sistem prompt'u
 *   🤖 AI RAW RESP.  — Gemini ham yanıtı (response.text ve candidates[].content.parts[].text kırpılır)
 *   💰 TOKEN & COST  — token sayaçları + USD maliyet tablosu
 *   ✅/⚠️ API RESP.   — istek çıkışı + süre
 */

const LINE = "═".repeat(72);
const DASH = "─".repeat(72);

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(2)}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem.toFixed(2)}s`;
}

function prettyMaybeJson(text: string): { body: string; wasJson: boolean } {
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

export function withApiAccessLog<A extends unknown[]>(
  apiPath: string,
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    const req = args[0];
    const method = req instanceof Request ? req.method : "UNKNOWN";
    const t0 = performance.now();
    console.log(
      [
        "",
        `╔${LINE}`,
        `║ 🚀 API REQUEST   ${method} ${apiPath}`,
        `╚${LINE}`,
      ].join("\n"),
    );
    try {
      const res = await handler(...args);
      const ms = performance.now() - t0;
      const emoji = res.status >= 500 ? "💥" : res.status >= 400 ? "⚠️" : "✅";
      console.log(
        [
          `╔${LINE}`,
          `║ ${emoji} API RESPONSE  ${method} ${apiPath}  status=${res.status}  dur=${formatDurationMs(ms)}`,
          `╚${LINE}`,
          "",
        ].join("\n"),
      );
      return res;
    } catch (err) {
      const ms = performance.now() - t0;
      console.log(
        [
          `╔${LINE}`,
          `║ 💥 API THROWN    ${method} ${apiPath}  dur=${formatDurationMs(ms)}`,
          `║    ${err instanceof Error ? err.message : String(err)}`,
          `╚${LINE}`,
          "",
        ].join("\n"),
      );
      throw err;
    }
  };
}

export function logTranslateSelectedText(text: string): void {
  console.log(
    [
      `┌─ 📝 SELECTED TEXT  (len=${text.length})`,
      ...text.split("\n").map((l) => `│  ${l}`),
      `└${DASH}`,
    ].join("\n"),
  );
}

/** İstek başına doldurulan alanları `{…}` ile gösteren şablon — modele gönderilmez. */
export function logAiPromptSkeleton(prompt: string): void {
  const { body, wasJson } = prettyMaybeJson(prompt);
  console.log(
    [
      `📋 AI PROMPT SKELETON (placeholders — chars=${prompt.length}, format=${wasJson ? "json" : "text"})`,
      body,
    ].join("\n"),
  );
}

export function logAiPromptFull(prompt: string): void {
  const { body, wasJson } = prettyMaybeJson(prompt);
  console.log(
    [
      `🧠 AI PROMPT (chars=${prompt.length}, format=${wasJson ? "json" : "text"})`,
      body,
    ].join("\n"),
  );
}

/** @google/genai GenerateContent yanıtı (yalnızca log için alan seçimi). */
type GeminiResponseLike = {
  candidates?: unknown;
  usageMetadata?: unknown;
  promptFeedback?: unknown;
  modelVersion?: unknown;
  /** Eski SDK'de fonksiyon; yeni SDK'de getter property. */
  text?: string | (() => string);
};

function extractResponseLike(result: unknown): GeminiResponseLike {
  if (typeof result !== "object" || result === null) return {} as GeminiResponseLike;
  const r = result as { response?: unknown } & GeminiResponseLike;
  if (r.response && typeof r.response === "object") {
    return r.response as GeminiResponseLike;
  }
  return r;
}

function readResponseText(resp: GeminiResponseLike): {
  text?: string;
  textCallError?: Record<string, unknown>;
  thrown?: unknown;
} {
  if (typeof resp.text === "string") return { text: resp.text };
  if (typeof resp.text === "function") {
    try {
      return { text: resp.text() };
    } catch (te) {
      return { textCallError: serializeAiSdkError(te), thrown: te };
    }
  }
  return { text: "" };
}

/** candidates[].content.parts[].text alanlarını "<cropped N chars>" ile değiştirir. */
function cropCandidatesText(candidates: unknown): unknown {
  if (!Array.isArray(candidates)) return candidates;
  return candidates.map((c) => {
    if (typeof c !== "object" || c === null) return c;
    const cand = c as Record<string, unknown>;
    const content = cand.content;
    if (typeof content !== "object" || content === null) return cand;
    const parts = (content as { parts?: unknown }).parts;
    if (!Array.isArray(parts)) return cand;
    const croppedParts = parts.map((p) => {
      if (typeof p !== "object" || p === null) return p;
      const part = p as Record<string, unknown>;
      if (typeof part.text === "string") {
        const len = part.text.length;
        return { ...part, text: `<cropped ${len} chars>` };
      }
      return part;
    });
    return {
      ...cand,
      content: { ...(content as Record<string, unknown>), parts: croppedParts },
    };
  });
}

/** @google/genai ve ağ hatalarını tek JSON nesnesine indirger. */
export function serializeAiSdkError(err: unknown): Record<string, unknown> {
  if (err === null || err === undefined) return { kind: "empty", value: String(err) };
  if (typeof err !== "object") return { kind: "non_object", value: String(err) };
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
    const resp = e.response as GeminiResponseLike;
    const { text, textCallError } = readResponseText(resp);
    const textLen = typeof text === "string" ? text.length : 0;
    return {
      kind: "GoogleGenAIResponseError",
      name: e.name ?? "Error",
      message: e.message,
      stack: e.stack,
      response: {
        candidates: cropCandidatesText(resp.candidates),
        usageMetadata: resp.usageMetadata,
        promptFeedback: resp.promptFeedback,
        modelVersion: resp.modelVersion,
        text: `<cropped ${textLen} chars>`,
        textCallError,
      },
    };
  }
  if (err instanceof Error) {
    return { kind: err.name, message: err.message, stack: err.stack };
  }
  return { kind: "unknown_object", stringified: JSON.stringify(err) };
}

/**
 * generateContent() başarılı döndüğünde ham yanıtı loglar.
 * `response.text` ve `candidates[].content.parts[].text` alanları tamamen kırpılır;
 * usageMetadata / modelVersion / finishReason / promptFeedback korunur.
 * @returns Birleşik metin (AI çıktısı) — parser tarafından kullanılır.
 */
export function logAiGeminiGenerateContentResult(result: unknown): string {
  const resp = extractResponseLike(result);
  const { text, textCallError, thrown } = readResponseText(resp);
  const textLen = typeof text === "string" ? text.length : 0;
  const modelVersion =
    typeof resp.modelVersion === "string" ? resp.modelVersion : "unknown";
  const firstCand =
    Array.isArray(resp.candidates) && typeof resp.candidates[0] === "object"
      ? (resp.candidates[0] as Record<string, unknown>)
      : null;
  const finishReason =
    typeof firstCand?.finishReason === "string"
      ? (firstCand.finishReason as string)
      : "?";

  const body = {
    candidates: cropCandidatesText(resp.candidates),
    usageMetadata: resp.usageMetadata,
    promptFeedback: resp.promptFeedback,
    modelVersion: resp.modelVersion,
    text: `<cropped ${textLen} chars>`,
    textCallError,
  };

  console.log(
    [
      `┌─ 🤖 AI RAW RESPONSE  model=${modelVersion}  finish=${finishReason}  (text cropped: ${textLen} chars)`,
      ...JSON.stringify(body, null, 2)
        .split("\n")
        .map((l) => `│  ${l}`),
      `└${DASH}`,
    ].join("\n"),
  );

  if (thrown !== undefined) throw thrown;
  return text ?? "";
}

/** generateContent() istisna fırlattığında (HTTP / ağ / SDK). */
export function logAiGeminiGenerateContentError(err: unknown): void {
  const serialized = serializeAiSdkError(err);
  console.log(
    [
      `┌─ 💥 AI ERROR`,
      ...JSON.stringify(serialized, null, 2)
        .split("\n")
        .map((l) => `│  ${l}`),
      `└${DASH}`,
    ].join("\n"),
  );
}

/** Model metni döndü ama JSON.parse başarısız. */
export function logAiResponseJsonParseFailure(rawText: string, err: unknown): void {
  const serialized = serializeAiSdkError(err);
  console.log(
    [
      `┌─ 💥 AI JSON PARSE FAIL  (rawLen=${rawText.length})`,
      `│  error: ${JSON.stringify(serialized)}`,
      `│  raw preview (first 400):`,
      ...rawText
        .slice(0, 400)
        .split("\n")
        .map((l) => `│    ${l}`),
      `└${DASH}`,
    ].join("\n"),
  );
}

export type AiUsageTotalsInput = {
  model: string;
  kind?: string | null;
  sourceLang?: string | null;
  targetLang?: string | null;
  selectedText?: string;
  fromCache: boolean;
  pricingConfigured: boolean;
  promptTokenCount: number;
  candidatesTokenCount: number;
  totalTokenCount: number;
  thoughtTokenCount?: number | null;
  /** Gemini context caching: bu input'un kaç tokeni cache'den geldi. */
  cachedContentTokenCount: number;
  inputPricePer1MUsd: number;
  /** Cache'den gelen input tokenları için indirimli fiyat ($/1M). */
  cachedInputPricePer1MUsd: number;
  outputPricePer1MUsd: number;
  /** Yalnızca cache'lenmemiş input (promptTokenCount - cachedContentTokenCount) bedeli. */
  inputCostUsd: number;
  /** Cache'den gelen input tokenlarının bedeli (genelde çok daha düşük). */
  cachedInputCostUsd: number;
  outputCostUsd: number;
  totalCostUsd: number;
  finishReason?: string | null;
};

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}
function fmtUsd(n: number): string {
  return n.toFixed(8);
}
function fmtPrice(n: number): string {
  return n.toFixed(4);
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

export function logAiUsageTotals(m: AiUsageTotalsInput): void {
  const LABEL_W = 28;
  const VALUE_W = 38;
  const mkRow = (k: string, v: string) =>
    `│ ${k.padEnd(LABEL_W)} │ ${truncate(v, VALUE_W).padEnd(VALUE_W)} │`;
  const top = `┌${"─".repeat(LABEL_W + 2)}┬${"─".repeat(VALUE_W + 2)}┐`;
  const mid = `├${"─".repeat(LABEL_W + 2)}┼${"─".repeat(VALUE_W + 2)}┤`;
  const bot = `└${"─".repeat(LABEL_W + 2)}┴${"─".repeat(VALUE_W + 2)}┘`;

  const uncachedPromptTokens = Math.max(
    0,
    m.promptTokenCount - m.cachedContentTokenCount,
  );
  /** Cache olmasaydı ödeyeceğimiz bedel (her şeyi full input fiyatı üzerinden). */
  const noCacheHypothetical =
    (m.promptTokenCount / 1_000_000) * m.inputPricePer1MUsd + m.outputCostUsd;
  const savingsUsd = Math.max(0, noCacheHypothetical - m.totalCostUsd);
  const savingsPct =
    noCacheHypothetical > 0
      ? `${((savingsUsd / noCacheHypothetical) * 100).toFixed(1)}%`
      : "0.0%";
  const cacheHitPct =
    m.promptTokenCount > 0
      ? `${((m.cachedContentTokenCount / m.promptTokenCount) * 100).toFixed(1)}%`
      : "0.0%";

  const rows: string[] = [];
  rows.push(mkRow("model", m.model));
  if (m.kind) rows.push(mkRow("kind", m.kind));
  if (m.sourceLang || m.targetLang)
    rows.push(mkRow("source → target", `${m.sourceLang ?? "?"} → ${m.targetLang ?? "?"}`));
  if (m.finishReason) rows.push(mkRow("finish reason", m.finishReason));
  rows.push(mkRow("from cache (resp)", m.fromCache ? "yes" : "no"));
  rows.push(mkRow("pricing configured", m.pricingConfigured ? "yes" : "no (USD=0)"));
  rows.push(mid);
  rows.push(mkRow("input tokens (total)", fmtInt(m.promptTokenCount)));
  rows.push(
    mkRow(
      "  ├ cached",
      `${fmtInt(m.cachedContentTokenCount)}  (${cacheHitPct})`,
    ),
  );
  rows.push(mkRow("  └ uncached", fmtInt(uncachedPromptTokens)));
  rows.push(mkRow("output tokens", fmtInt(m.candidatesTokenCount)));
  if (typeof m.thoughtTokenCount === "number")
    rows.push(mkRow("thought tokens", fmtInt(m.thoughtTokenCount)));
  rows.push(mkRow("total tokens", fmtInt(m.totalTokenCount)));
  rows.push(mid);
  rows.push(mkRow("input $/1M (full)", fmtPrice(m.inputPricePer1MUsd)));
  rows.push(mkRow("input $/1M (cached)", fmtPrice(m.cachedInputPricePer1MUsd)));
  rows.push(mkRow("output $/1M", fmtPrice(m.outputPricePer1MUsd)));
  rows.push(mkRow("input cost USD (uncached)", fmtUsd(m.inputCostUsd)));
  rows.push(mkRow("cached input cost USD", fmtUsd(m.cachedInputCostUsd)));
  rows.push(mkRow("output cost USD", fmtUsd(m.outputCostUsd)));
  rows.push(mid);
  rows.push(mkRow("TOTAL cost USD", fmtUsd(m.totalCostUsd)));
  rows.push(mkRow("w/o cache would cost", fmtUsd(noCacheHypothetical)));
  rows.push(mkRow("cache savings USD", `${fmtUsd(savingsUsd)}  (${savingsPct})`));

  console.log(
    [
      `┌─ 💰 TOKEN USAGE & COST${m.selectedText ? `  sel="${truncate(m.selectedText.replace(/\s+/g, " "), 48)}"` : ""}`,
      top,
      ...rows,
      bot,
      `└${DASH}`,
    ].join("\n"),
  );
}
