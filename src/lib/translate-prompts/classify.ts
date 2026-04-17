import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import { appendJsonShapeBlock, CLASSIFY_JSON_SHAPE } from "./prompt-output-shapes";
import { udTypesConstraintText } from "./ud-codes";
import type { ClassifyResult, TranslateContentType } from "./types";

const CONTENT_TYPE_ENUM: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: ["paragraph", "sentence", "word", "phrase"],
  description: "paragraph = multi-sentence block; sentence = one clause; phrase = idiom/fixed expression; word = single token",
};

export function buildClassifyResponseSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      isValid: {
        type: SchemaType.BOOLEAN,
        description:
          "false if selection is empty noise, random characters, or not a meaningful linguistic unit",
      },
      source_lang: {
        type: SchemaType.STRING,
        description:
          "ISO 639-1 lowercase: language the selection is actually written in (script/vocabulary), not the learner's most-used language unless truly ambiguous",
      },
      content_type: CONTENT_TYPE_ENUM,
      isPrivate: {
        type: SchemaType.BOOLEAN,
        description:
          "true if content contains severe profanity, credentials, card/bank numbers, government IDs, or personally identifying address",
      },
    },
    required: ["isValid", "source_lang", "content_type", "isPrivate"],
  } satisfies Schema;
}

export function buildClassifyPrompt(input: {
  selectedText: string;
  targetLangCode: string;
  /** Azalan öncelik sırası (yüzde ile); boşsa talimat yok */
  sourceLangRanking: { lang: string; percent: number }[];
}): string {
  const rankingBlock =
    input.sourceLangRanking.length > 0
      ? [
          "The learner often translates FROM these languages (ordered by PRIORITY — first = most frequent):",
          JSON.stringify(input.sourceLangRanking),
          "Use this list ONLY as a tie-breaker when the same surface form could plausibly belong to two or more languages (e.g. identical spelling in different languages).",
          "Never pick a language from this list when the selection's script, spelling, and vocabulary clearly point to a different language.",
          "",
        ].join("\n")
      : "";

  return [
    "You are a strict JSON classifier for a language-learning assistant.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(CLASSIFY_JSON_SHAPE),
    rankingBlock,
    `Learner target (explanation) language code: "${input.targetLangCode}".`,
    "",
    "source_lang rules (critical):",
    "- Decide source_lang from the ACTUAL orthography and wording of the selection, not from the learner's habits.",
    "- Vietnamese (vi) uses Latin letters with distinctive diacritics (ă â đ ê ô ơ ư and tone marks). Plain ASCII words like \"catch\" or \"hello\" are not Vietnamese unless the whole selection is unmistakably Vietnamese in context.",
    "- If the selection is unambiguously in one language, output that code even if it is not first in the learner priority list.",
    "",
    "Tasks:",
    "1) isValid: Is this a meaningful phrase/sentence/word/paragraph for study, or nonsense/noise?",
    "2) source_lang: ISO 639-1 two-letter code for the language the selection is written in.",
    `3) content_type: "paragraph" if multiple sentences or clearly a block of prose (even without perfect punctuation).`,
    '"sentence" if roughly one sentence or main clause.',
    '"phrase" if fixed expression / idiom / short non-sentential chunk.',
    '"word" if a single lexical item (possibly hyphenated compound).',
    "4) isPrivate: true only for highly sensitive content (credentials, explicit threats, full street address + person, etc.).",
    "",
    "UD reminder (for your own reasoning only): allowed coarse POS tags if needed later: " +
      udTypesConstraintText(),
    "",
    "Selected text:",
    '"""',
    input.selectedText,
    '"""',
  ].join("\n");
}

const CONTENT_TYPES = new Set<TranslateContentType>([
  "paragraph",
  "sentence",
  "word",
  "phrase",
]);

export function normalizeClassifyPayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  return {
    isValid: Boolean(o.isValid),
    source_lang: String(o.source_lang ?? "")
      .trim()
      .toLowerCase()
      .slice(0, 8),
    content_type: String(o.content_type ?? "")
      .trim()
      .toLowerCase(),
    isPrivate: Boolean(o.isPrivate),
  };
}

export function isClassifyResult(parsed: unknown): parsed is ClassifyResult {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (typeof o.isValid !== "boolean") return false;
  if (typeof o.isPrivate !== "boolean") return false;
  if (typeof o.source_lang !== "string" || o.source_lang.length < 2) return false;
  if (typeof o.content_type !== "string") return false;
  if (!CONTENT_TYPES.has(o.content_type as TranslateContentType)) return false;
  return true;
}
