import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import { ALLOWED_UD_TYPES } from "./ud-codes";
import { appendJsonShapeBlock, SENTENCE_JSON_SHAPE } from "./prompt-output-shapes";
import {
  contentCompletenessInstructionLines,
  internalConsistencyInstructionLines,
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
} from "./target-lang-instruction";
import type { SentenceAnalysisPayload } from "./types";

const udEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const fixedPhraseInSentenceSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    sourceSpan: {
      type: SchemaType.STRING,
      description:
        "Exact contiguous substring from the source sentence (multi-word allowed)",
    },
    meaningInTarget: {
      type: SchemaType.STRING,
      description:
        "Brief gloss in TARGET: idiomatic meaning with same vulgarity/register as source phrase — not a polite rewrite",
    },
  },
  required: ["sourceSpan", "meaningInTarget"],
};

const sentencePartSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    udType: udEnum,
    originalSpan: {
      type: SchemaType.STRING,
      description: "Exact contiguous substring from the sentence (include trailing punctuation attached to this span)",
    },
    segmentTranslations: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
      description:
        "Short contextual renderings in TARGET for this span — same role and rough taboo level as in the sentence (intensifier vs directed insult); do not swap unrelated strong slurs",
    },
    gloss: {
      type: SchemaType.STRING,
      description:
        "Non-empty brief grammatical/semantic/register note in TARGET (never empty). Must not replace segmentTranslations with a watered-down meaning",
    },
    isEmphasis: {
      type: SchemaType.BOOLEAN,
      description: "True if this span carries emphatic or contrastive stress in the sentence",
    },
    roleLabel: {
      type: SchemaType.STRING,
      description: "Optional short learner-language label, e.g. emphasized element",
    },
  },
  required: [
    "udType",
    "originalSpan",
    "segmentTranslations",
    "gloss",
    "isEmphasis",
    "roleLabel",
  ],
};

export function buildSentenceResponseSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      translation: {
        type: SchemaType.STRING,
        description:
          "Natural translation: full content; tone matches breakdown spans — no field contradicts another in the same JSON",
      },
      falseFriendsWarning: {
        type: SchemaType.STRING,
        description: "Empty if none; else short warning in target language about false friends",
      },
      breakdown: {
        type: SchemaType.OBJECT,
        properties: {
          parts: {
            type: SchemaType.ARRAY,
            description:
              "Ordered spans that PARTITION the entire source sentence (no gaps, no overlaps); must not be sparse",
            items: sentencePartSchema,
          },
        },
        required: ["parts"],
      },
      fixedPhrases: {
        type: SchemaType.ARRAY,
        items: fixedPhraseInSentenceSchema,
        description:
          "ONLY non-compositional idioms or phrasal verbs with non-literal meaning (max ~6); empty [] if none — exclude grammar chunks and transparent collocations",
      },
    },
    required: ["translation", "falseFriendsWarning", "breakdown", "fixedPhrases"],
  } satisfies Schema;
}

export function buildSentencePrompt(input: {
  sentence: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
}): string {
  return [
    "You are an expert syntactic annotator and translator for learners.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(SENTENCE_JSON_SHAPE),
    `Source (${input.sourceLang} / ${input.sourceLangName}), target (${input.targetLang} / ${input.targetLangName}).`,
    ...strictTargetLanguageInstructionLines(input.targetLang, input.targetLangName),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "translation: natural full sentence in target language; match source rudeness/vulgarity (no softening) AND full propositional content (see CONTENT COVERAGE above). Opening exclamations like \"Oh, fuck!\" must stay **exclamatory profanity** in the target — never replace with unrelated \"fool/stupid\" phrasing (see REGISTER: exclamatory interjections).",
    "falseFriendsWarning: mention risky pairs (e.g. English actual vs German aktuell) in target language, or empty string.",
    "",
    "breakdown.parts (CRITICAL — full coverage, not sparse):",
    "- The parts array MUST be a complete PARTITION of the sentence string: concatenate originalSpan values in order with NO gaps and NO overlaps; every character of the sentence must appear in exactly one part.",
    "- Do NOT return only a handful of scattered function words while skipping main content (verbs, nouns, adjectives, idioms). Learners must see the whole sentence analyzed.",
    "- Multi-word units that belong together MUST be one span: subordinate clause openers (e.g. \"Auch wenn\"), separable-verb pieces, and idioms such as \"einen kühlen Kopf bewahren\" as ONE originalSpan when it is one semantic predicate.",
    "- English vulgar **degree intensifiers** with adjectives/adverbs: keep \"as fuck\", \"as shit\", \"as hell\" (when paired with prior \"as\"), \"so fucking\", \"fucking\" immediately modifying the next adjective/adverb, etc. as **one originalSpan** with the word they intensify when needed for a correct gloss — so you do not output a standalone wrong translation for an isolated \"fuck\" that reads like an unrelated personal slur in the target language.",
    "- Typical medium sentences: expect many parts (rough guide: at least one part per content word cluster; often 10+ segments for long sentences). Very short sentences may have fewer.",
    "- Attach commas and sentence-final punctuation to the span they grammatically belong to (usually the preceding clause or word).",
    "- For EVERY part: gloss MUST be non-empty (brief role/meaning in target language); segmentTranslations MUST have at least one string; udType from enum only.",
    "- segmentTranslations for a rude/taboo originalSpan: match strength **and** the correct semantic role (intensifier vs insult vs verb); never a random strong curse with different meaning (see REGISTER AND TONE FIDELITY).",
    "- roleLabel may be \"\" if none; isEmphasis as appropriate.",
    "",
    "isEmphasis: mark emphatic or contrastive stress.",
    "",
    "fixedPhrases (strict): ONLY items where the expression is NON-COMPOSITIONAL — the meaning of the whole is NOT obvious from the words alone (idioms, truly non-literal phrasal verbs, frozen figurative expressions).",
    "EXCLUDE from fixedPhrases: (1) ordinary grammar (negation + have, auxiliaries, contractions like let's, subject + modal), (2) transparent noun phrases whose meaning is the sum of parts (e.g. \"much time\", \"main issue\"), (3) generic adjective+noun or adverb+adjective pairs, (4) anything already covered as plain vocabulary in breakdown.parts.",
    "If the sentence has no real idiom or non-literal phrasal verb, return fixedPhrases: [].",
    "When in doubt, omit — prefer an empty list over listing filler chunks.",
    "Each sourceSpan must be an exact substring of the sentence; meaningInTarget in TARGET language (idiomatic sense).",
    "",
    "Sentence:",
    '"""',
    input.sentence,
    '"""',
  ].join("\n");
}

export function normalizeSentencePayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  const bd = o.breakdown;
  const rawParts: unknown[] =
    typeof bd === "object" &&
    bd !== null &&
    Array.isArray((bd as Record<string, unknown>).parts)
      ? ((bd as Record<string, unknown>).parts as unknown[])
      : [];
  const parts = rawParts;
  const rawFp = Array.isArray(o.fixedPhrases) ? o.fixedPhrases : [];
  const fixedPhrases = rawFp
    .map((item) => {
      if (typeof item !== "object" || item === null) {
        return { sourceSpan: "", meaningInTarget: "" };
      }
      const x = item as Record<string, unknown>;
      return {
        sourceSpan: String(x.sourceSpan ?? ""),
        meaningInTarget: String(x.meaningInTarget ?? ""),
      };
    })
    .filter(
      (x) => x.sourceSpan.trim().length > 0 && x.meaningInTarget.trim().length > 0,
    )
    .slice(0, 6);
  return {
    translation: String(o.translation ?? ""),
    falseFriendsWarning:
      o.falseFriendsWarning === null || o.falseFriendsWarning === undefined
        ? ""
        : String(o.falseFriendsWarning),
    fixedPhrases,
    breakdown: {
      parts: parts.map((item) => {
        if (typeof item !== "object" || item === null) {
          return {
            udType: "X",
            originalSpan: "",
            segmentTranslations: [] as string[],
            gloss: "",
            isEmphasis: false,
            roleLabel: "",
          };
        }
        const p = item as Record<string, unknown>;
        const st = Array.isArray(p.segmentTranslations)
          ? p.segmentTranslations.filter((x): x is string => typeof x === "string")
          : [];
        const glossRaw = String(p.gloss ?? "").trim();
        return {
          udType: String(p.udType ?? "X").toUpperCase(),
          originalSpan: String(p.originalSpan ?? ""),
          segmentTranslations: st.length > 0 ? st : ["—"],
          gloss: glossRaw.length > 0 ? glossRaw : "—",
          isEmphasis: Boolean(p.isEmphasis),
          roleLabel: String(p.roleLabel ?? ""),
        };
      }),
    },
  };
}

export function isSentenceAnalysisPayload(
  parsed: unknown,
): parsed is SentenceAnalysisPayload {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (typeof o.translation !== "string") return false;
  const bd = o.breakdown;
  if (typeof bd !== "object" || bd === null) return false;
  const parts = (bd as Record<string, unknown>).parts;
  if (!Array.isArray(parts)) return false;
  if (o.fixedPhrases !== undefined && !Array.isArray(o.fixedPhrases)) {
    return false;
  }
  return true;
}
