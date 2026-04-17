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
    form: {
      type: SchemaType.STRING,
      description:
        "Inflected or related surface form in the SOURCE language (same language as headword; correct script for that row).",
    },
    meaningInTarget: {
      type: SchemaType.STRING,
      description:
        "Always: TARGET-language translation of `form`, then one space, then parentheses with a SHORT grammatical label ONLY in TARGET (tense, mood, aspect, person, etc.). Pattern like: \"başladı (geçmiş zaman)\". Never omit the translation before the parentheses.",
    },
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
          "TARGET only: ONE short dictionary-style gloss (typically 1–6 words) — the primary semantic equivalent of the headword for the chosen sense. Literal/core denotation; not a full sentence, not a long paraphrase, not a euphemism that hides the sense unless the source is euphemistic. Put register/tone/teaching prose in meaningExplanationTarget instead.",
      },
      meaningExplanationTarget: {
        type: SchemaType.STRING,
        description:
          "TARGET only: Explain register, emotional tone, collocations, and when to use/avoid — NOT a second translation line; do not duplicate directTranslation as a long synonym string.",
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
          "3–8 rows when the word inflects; [] only if truly invariable. Each row: form = SOURCE surface; meaningInTarget = TARGET equivalent + space + (label in TARGET).",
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
    "",
    "directTranslation vs meaningExplanationTarget (critical):",
    "- `directTranslation` = the learner-facing **short lexical equivalent** in the TARGET language for this headword in the intended sense — what a bilingual dictionary prints as the **first gloss** (usually 1–6 words). It must match the **direct semantic content** of the headword for that sense (including degree of intensity/register when the word is coarse or technical — do not replace it with an unrelated soft euphemism unless the source itself is mild).",
    "- If a parent sentence is given, choose the sense **supported by that context**; otherwise choose the most common dictionary sense.",
    "- `meaningExplanationTarget` = **only** teaching prose: nuance, register, taboo level, typical subjects/objects, false-friend notes — **not** a second full translation and **not** a place to hide the gloss behind vague wording.",
    "- Never stuff explanatory sentences into `directTranslation`; never leave `directTranslation` vague while putting the real equivalent only inside `meaningExplanationTarget`.",
    "",
    "Consistency (critical): lemma, synonyms, antonyms, examples.source, and inflections.form must all be in the SAME language — the language the headword actually belongs to.",
    "If the stated Source code could be wrong, still fill lemma/synonyms/antonyms/examples.source in that true language (match script and vocabulary; do not write English synonyms while claiming Vietnamese).",
    "synonyms/antonyms: that language only, max 5 each.",
    "examples: source sentences in SOURCE language; \"target\" column must be ONLY in the learner target language (see ISO above).",
    "falseFriendsWarning: in TARGET language only, or empty.",
    "",
    "inflections (required row shape — follow every time):",
    "- Each object: `form` MUST be the actual SOURCE-language surface for that conjugation/variant (real characters in the source script, not an English gloss).",
    "- `meaningInTarget` MUST be: the TARGET-language translation of that exact `form`, then ONE space, then parentheses containing a short pedagogical label ONLY in TARGET naming the inflection (tense, mood, aspect, person, etc.). Example for Chinese→Turkish: form \"开始了\", meaningInTarget \"başladı (geçmiş zaman)\".",
    "- Never put the grammar note outside parentheses; never output only a label without the translated target form before it.",
    "- Include several common contrasts when the lemma inflects (e.g. tenses, imperative, negated forms). Use [] only when the word is genuinely invariable with nothing useful to list.",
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
