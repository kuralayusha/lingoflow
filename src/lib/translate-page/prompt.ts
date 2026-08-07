import type { Schema } from "@google/genai";
import { Type } from "@google/genai";

/** Translation-only page batches — no breakdown / morphology / multi-agent. */
export function buildPageTranslateStaticInstruction(opts: {
  targetLangCode: string;
  targetLangName: string;
}): string {
  return [
    "You are a professional translator.",
    `Translate each input sentence into ${opts.targetLangName} (${opts.targetLangCode}).`,
    "Return JSON only: { \"translations\": string[] }.",
    "translations MUST have the same length and order as the input sentences array.",
    "Preserve meaning and tone. Do not add explanations, notes, labels, or markup.",
    "Keep proper nouns when appropriate. Do not translate URLs or email addresses.",
  ].join("\n");
}

export function buildPageTranslateUserPayload(opts: {
  sentences: string[];
  sourceLang?: string | null;
}): string {
  const body: { sentences: string[]; sourceLang?: string } = {
    sentences: opts.sentences,
  };
  const sl = opts.sourceLang?.trim();
  if (sl) body.sourceLang = sl;
  return JSON.stringify(body);
}

export function buildPageTranslateResponseSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      translations: {
        type: Type.ARRAY,
        description:
          "One translated string per input sentence, same order and length",
        items: { type: Type.STRING },
      },
    },
    required: ["translations"],
  };
}

export function normalizePageTranslations(
  parsed: unknown,
  expectedLen: number,
  fallbacks: string[],
): string[] {
  const raw =
    typeof parsed === "object" &&
    parsed !== null &&
    "translations" in parsed &&
    Array.isArray((parsed as { translations: unknown }).translations)
      ? (parsed as { translations: unknown[] }).translations
      : [];

  const out: string[] = [];
  for (let i = 0; i < expectedLen; i++) {
    const v = raw[i];
    if (typeof v === "string" && v.trim().length > 0) {
      out.push(v.trim());
    } else {
      out.push(fallbacks[i] ?? "");
    }
  }
  return out;
}
