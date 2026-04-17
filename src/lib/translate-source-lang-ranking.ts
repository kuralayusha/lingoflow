import type { LangMixJsonEntry } from "@/lib/settings-service";

export type SourceLangRankEntry = { lang: string; percent: number };

function parsePercentageJson(raw: unknown): SourceLangRankEntry[] {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) return [];
  const out: SourceLangRankEntry[] = [];
  for (const x of raw) {
    if (typeof x !== "object" || x === null) continue;
    const o = x as Record<string, unknown>;
    const lang = typeof o.lang === "string" ? o.lang.trim().toLowerCase().slice(0, 8) : "";
    const percent =
      typeof o.percent === "number" && Number.isFinite(o.percent)
        ? o.percent
        : Number(o.percent);
    if (!lang || !Number.isFinite(percent)) continue;
    out.push({ lang, percent });
  }
  out.sort((a, b) => b.percent - a.percent || a.lang.localeCompare(b.lang));
  return out;
}

/**
 * Çeviri API sırası: önce source_lang_percentage, yoksa source_lang_mix, yoksa yedek kod listesi.
 */
export function buildSourceLangProbeOrder(input: {
  sourceLangPercentage: unknown;
  sourceLangMix: unknown;
  francIso6391: string | null;
  fallbackChain: string[];
}): string[] {
  const fromPct = parsePercentageJson(input.sourceLangPercentage);
  const fromMix = parsePercentageJson(input.sourceLangMix) as LangMixJsonEntry[];
  const primary = fromPct.length > 0 ? fromPct : fromMix;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of primary) {
    const lang = e.lang.trim().toLowerCase().slice(0, 8);
    if (!lang || seen.has(lang)) continue;
    seen.add(lang);
    out.push(lang);
  }
  if (input.francIso6391) {
    const f = input.francIso6391.trim().toLowerCase().slice(0, 8);
    if (f && !seen.has(f)) {
      seen.add(f);
      out.push(f);
    }
  }
  for (const lang of input.fallbackChain) {
    const l = lang.trim().toLowerCase().slice(0, 8);
    if (!l || seen.has(l)) continue;
    seen.add(l);
    out.push(l);
  }
  return out;
}

export function rankingForClassifyPrompt(
  sourceLangPercentage: unknown,
  sourceLangMix: unknown,
): SourceLangRankEntry[] {
  const fromPct = parsePercentageJson(sourceLangPercentage);
  if (fromPct.length > 0) return fromPct;
  return parsePercentageJson(sourceLangMix);
}
