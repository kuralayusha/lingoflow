import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import { ALLOWED_UD_TYPES } from "./ud-codes";
import { appendJsonShapeBlock, DICTIONARY_JSON_SHAPE } from "./prompt-output-shapes";
import { strictTargetLanguageInstructionLines } from "./target-lang-instruction";
import type { DictionaryAnalysisPayload } from "./types";

const udEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const inflSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    form: { type: SchemaType.STRING },
    meaningInTarget: { type: SchemaType.STRING },
  },
  required: ["form", "meaningInTarget"],
};

const exSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    source: { type: SchemaType.STRING },
    target: { type: SchemaType.STRING },
  },
  required: ["source", "target"],
};

export function buildDictionaryWordResponseSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      pronunciationRule: {
        type: SchemaType.STRING,
        description: "How to pronounce in SOURCE language (IPA or conventional, slashes)",
      },
      udHeadCategory: udEnum,
      directTranslation: {
        type: SchemaType.STRING,
        description:
          "Head translation in TARGET language only (ISO target from request); never English unless target is en",
      },
      meaningExplanationTarget: {
        type: SchemaType.STRING,
        description:
          "Sense explained ONLY in TARGET language; no English unless target is en",
      },
      isLemmaSurface: {
        type: SchemaType.BOOLEAN,
        description: "True if the selected token is already the dictionary lemma/root form",
      },
      lemma: { type: SchemaType.STRING, description: "Lemma / root form in source language" },
      inflections: {
        type: SchemaType.ARRAY,
        items: inflSchema,
        description:
          "Other surface forms; meaningInTarget ONLY in TARGET language (max ~8 items)",
      },
      synonyms: {
        type: SchemaType.ARRAY,
        items: { type: SchemaType.STRING },
      },
      antonyms: {
        type: SchemaType.ARRAY,
        items: { type: SchemaType.STRING },
      },
      examples: {
        type: SchemaType.ARRAY,
        items: exSchema,
        description: "Up to 5 bilingual example pairs in source/target",
      },
      falseFriendsWarning: {
        type: SchemaType.STRING,
        description: "Warning in TARGET language only, or empty",
      },
    },
    required: [
      "pronunciationRule",
      "udHeadCategory",
      "directTranslation",
      "meaningExplanationTarget",
      "isLemmaSurface",
      "lemma",
      "inflections",
      "synonyms",
      "antonyms",
      "examples",
      "falseFriendsWarning",
    ],
  } satisfies Schema;
}

export function buildDictionaryWordPrompt(input: {
  word: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
  parentSentence?: string;
}): string {
  const ctx = input.parentSentence?.trim()
    ? [
        "Parent sentence (for disambiguation — e.g. bank river vs bank money):",
        '"""',
        input.parentSentence.trim(),
        '"""',
        "",
      ].join("\n")
    : "";

  return [
    "You are a lexicographer for multilingual learners.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(DICTIONARY_JSON_SHAPE),
    ctx,
    `Source (${input.sourceLang} / ${input.sourceLangName}), target (${input.targetLang} / ${input.targetLangName}).`,
    ...strictTargetLanguageInstructionLines(input.targetLang, input.targetLangName),
    "",
    "Focus headword:",
    '"""',
    input.word,
    '"""',
    "",
    "pronunciationRule in the REAL language of the headword (see consistency rule below).",
    "udHeadCategory: coarse universal tag for the headword.",
    "Consistency (critical): lemma, synonyms, antonyms, examples.source, and inflections.form must all be in the SAME language — the language the headword actually belongs to.",
    "If the stated Source code could be wrong, still fill lemma/synonyms/antonyms/examples.source in that true language (match script and vocabulary; do not write English synonyms while claiming Vietnamese).",
    "synonyms/antonyms: that language only, max 5 each.",
    "examples: source sentences in SOURCE language; \"target\" column must be ONLY in the learner target language (see ISO above).",
    "falseFriendsWarning: in TARGET language only, or empty.",
    "",
  ].join("\n");
}

export function normalizeDictionaryPayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  const infl = Array.isArray(o.inflections) ? o.inflections : [];
  const syn = Array.isArray(o.synonyms)
    ? o.synonyms.filter((x): x is string => typeof x === "string")
    : [];
  const ant = Array.isArray(o.antonyms)
    ? o.antonyms.filter((x): x is string => typeof x === "string")
    : [];
  const ex = Array.isArray(o.examples) ? o.examples : [];
  return {
    pronunciationRule: String(o.pronunciationRule ?? ""),
    udHeadCategory: String(o.udHeadCategory ?? "X").toUpperCase(),
    directTranslation: String(o.directTranslation ?? ""),
    meaningExplanationTarget: String(o.meaningExplanationTarget ?? ""),
    isLemmaSurface: Boolean(o.isLemmaSurface),
    lemma: String(o.lemma ?? ""),
    inflections: infl.map((item) => {
      if (typeof item !== "object" || item === null) {
        return { form: "", meaningInTarget: "" };
      }
      const x = item as Record<string, unknown>;
      return {
        form: String(x.form ?? ""),
        meaningInTarget: String(x.meaningInTarget ?? ""),
      };
    }),
    synonyms: syn.slice(0, 5),
    antonyms: ant.slice(0, 5),
    examples: ex
      .map((item) => {
        if (typeof item !== "object" || item === null) {
          return { source: "", target: "" };
        }
        const e = item as Record<string, unknown>;
        return { source: String(e.source ?? ""), target: String(e.target ?? "") };
      })
      .slice(0, 6),
    falseFriendsWarning:
      o.falseFriendsWarning === null || o.falseFriendsWarning === undefined
        ? ""
        : String(o.falseFriendsWarning),
  };
}

export function isDictionaryAnalysisPayload(
  parsed: unknown,
): parsed is DictionaryAnalysisPayload {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  const keys = [
    "pronunciationRule",
    "udHeadCategory",
    "directTranslation",
    "meaningExplanationTarget",
    "lemma",
    "inflections",
    "synonyms",
    "antonyms",
    "examples",
  ] as const;
  for (const k of keys) {
    if (!(k in o)) return false;
  }
  if (typeof o.isLemmaSurface !== "boolean") return false;
  return true;
}
