import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import { ALLOWED_UD_TYPES } from "./ud-codes";
import { appendJsonShapeBlock, PHRASE_JSON_SHAPE } from "./prompt-output-shapes";
import { strictTargetLanguageInstructionLines } from "./target-lang-instruction";
import type { PhraseAnalysisPayload } from "./types";

const udEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const phrasePartSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    udType: udEnum,
    originalSpan: { type: SchemaType.STRING },
    segmentTranslations: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.STRING,
        description: "Rendering in TARGET language per schema",
      },
    },
    gloss: {
      type: SchemaType.STRING,
      description: "Brief grammatical note in TARGET language only",
    },
    isEmphasis: { type: SchemaType.BOOLEAN },
  },
  required: [
    "udType",
    "originalSpan",
    "segmentTranslations",
    "gloss",
    "isEmphasis",
  ],
};

export function buildPhraseResponseSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      literalTranslation: {
        type: SchemaType.STRING,
        description:
          "Deliberately literal rendering in TARGET language only (ISO from request); not English unless target is en",
      },
      idiomaticTranslation: {
        type: SchemaType.STRING,
        description: "Natural meaning in TARGET language only",
      },
      meta: {
        type: SchemaType.OBJECT,
        properties: {
          register: {
            type: SchemaType.STRING,
            description: `ONLY in learner target language (not English unless target is "en")`,
          },
          emotionalTone: {
            type: SchemaType.STRING,
            description: `ONLY in learner target language (not English unless target is "en")`,
          },
          usageContext: {
            type: SchemaType.STRING,
            description: `ONLY in learner target language (not English unless target is "en")`,
          },
        },
        required: ["register", "emotionalTone", "usageContext"],
      },
      breakdown: {
        type: SchemaType.OBJECT,
        properties: {
          parts: { type: SchemaType.ARRAY, items: phrasePartSchema },
          tenseAndConjugation: {
            type: SchemaType.STRING,
            description:
              "Tense and verb rules — ONLY in learner target language (not English unless target is en)",
          },
          prepositionsOrCases: {
            type: SchemaType.STRING,
            description:
              "Prep/case notes — ONLY in learner target language (not English unless target is en)",
          },
        },
        required: ["parts", "tenseAndConjugation", "prepositionsOrCases"],
      },
      falseFriendsWarning: {
        type: SchemaType.STRING,
        description: "In TARGET language only or empty",
      },
    },
    required: [
      "literalTranslation",
      "idiomaticTranslation",
      "meta",
      "breakdown",
      "falseFriendsWarning",
    ],
  } satisfies Schema;
}

export function buildPhrasePrompt(input: {
  phrase: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
}): string {
  return [
    "You explain fixed expressions and idioms for language learners.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(PHRASE_JSON_SHAPE),
    `Source (${input.sourceLang} / ${input.sourceLangName}), target (${input.targetLang} / ${input.targetLangName}).`,
    ...strictTargetLanguageInstructionLines(input.targetLang, input.targetLangName),
    "",
    "literalTranslation may be humorous or unnatural on purpose, but still written ONLY in the target language above.",
    "idiomaticTranslation captures the real meaning (1+1=3 cases), ONLY in the target language.",
    "meta.* and breakdown prose must be ONLY in the target language — never English unless target is en.",
    "breakdown.parts use ONLY allowed udType enum values; originalSpan copied exactly from the phrase (source language).",
    "",
    "Phrase:",
    '"""',
    input.phrase,
    '"""',
  ].join("\n");
}

export function normalizePhrasePayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  const metaIn = o.meta;
  const meta =
    typeof metaIn === "object" && metaIn !== null
      ? (metaIn as Record<string, unknown>)
      : {};
  const bdIn = o.breakdown;
  const bd =
    typeof bdIn === "object" && bdIn !== null
      ? (bdIn as Record<string, unknown>)
      : {};
  const parts = Array.isArray(bd.parts) ? bd.parts : [];
  return {
    literalTranslation: String(o.literalTranslation ?? ""),
    idiomaticTranslation: String(o.idiomaticTranslation ?? ""),
    meta: {
      register: String(meta.register ?? ""),
      emotionalTone: String(meta.emotionalTone ?? ""),
      usageContext: String(meta.usageContext ?? ""),
    },
    breakdown: {
      parts: parts.map((item) => {
        if (typeof item !== "object" || item === null) {
          return {
            udType: "X",
            originalSpan: "",
            segmentTranslations: [] as string[],
            gloss: "",
            isEmphasis: false,
          };
        }
        const p = item as Record<string, unknown>;
        const st = Array.isArray(p.segmentTranslations)
          ? p.segmentTranslations.filter((x): x is string => typeof x === "string")
          : [];
        return {
          udType: String(p.udType ?? "X").toUpperCase(),
          originalSpan: String(p.originalSpan ?? ""),
          segmentTranslations: st,
          gloss: String(p.gloss ?? ""),
          isEmphasis: Boolean(p.isEmphasis),
        };
      }),
      tenseAndConjugation: String(bd.tenseAndConjugation ?? ""),
      prepositionsOrCases: String(bd.prepositionsOrCases ?? ""),
    },
    falseFriendsWarning:
      o.falseFriendsWarning === null || o.falseFriendsWarning === undefined
        ? ""
        : String(o.falseFriendsWarning),
  };
}

export function isPhraseAnalysisPayload(
  parsed: unknown,
): parsed is PhraseAnalysisPayload {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (typeof o.literalTranslation !== "string") return false;
  if (typeof o.idiomaticTranslation !== "string") return false;
  const m = o.meta;
  if (typeof m !== "object" || m === null) return false;
  const b = o.breakdown;
  if (typeof b !== "object" || b === null) return false;
  return true;
}
