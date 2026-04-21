/**
 * Sunucu konsolunda yalnızca bu modülün ürettiği satırları hedefliyoruz:
 * - /api route giriş/çıkış + süre
 * - /api/translate için seçili metin, tam AI prompt/yanıt, token maliyeti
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

export function logAiResponseFull(rawText: string): void {
  const { body, wasJson } = prettyBody(rawText);
  logLine({
    msg: "ai_response_full",
    charLength: rawText.length,
    format: wasJson ? "json" : "text",
  });
  console.log(body);
}

export function logAiUsageTotals(meta: Record<string, unknown>): void {
  console.log(JSON.stringify({ msg: "ai_usage_total", ...meta }, null, 2));
}
