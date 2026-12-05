import type { Schema } from "@google/genai";
import { Type } from "@google/genai";

import type { UniversalWordContract } from "@/lib/translate-prompts/grammar-contract";

export type TutorInputType = "word" | "sentence" | "multiple";

/** v1 = flat LearnerAnalysisJson only; v2 = stored together with grammarContract */
export type GrammarSchemaVersion = 1 | 2;

export type BreakdownPart = {
  label: string;
  span: string;
  /** Natural rendering of this span in the learner (target) language */
  segmentTranslation: string;
  gloss: string;
};

export type SentenceBreakdown = {
  parts: BreakdownPart[];
};

/** Language Tutor structured output; API + extension contract */
export type LearnerAnalysisJson = {
  inputType: TutorInputType;
  original: string;
  /** ISO code from server settings; must match */
  targetLanguage: string;
  /** Detected source language ISO 639-1 (e.g. en, de, tr) */
  sourceLanguage: string;
  /** Detected source language name as commonly written by native speakers (e.g. English, Türkçe, Deutsch) */
  sourceLanguageName: string;
  /** Learner language name as native speakers write it (must match targetLanguage code, e.g. Türkçe for tr) */
  targetLanguageName: string;
  analysis: {
    meaning: string;
    grammar: string;
    synonyms: string[];
    collocations: string[];
    antonyms: string[];
    breakdown: SentenceBreakdown;
    variation: string;
  };
  translation: string;
  /**
   * Pronunciation in the source language: IPA or the usual notation, mostly between slashes (e.g. /ˈfæmɪli/).
   * Only for inputType === "word"; "" for sentence/multiple.
   */
  sourcePronunciation: string;
  examples: { source: string; target: string; isFigurative?: boolean }[];
  /** Full v2 contract from the word cache — otherwise meaning comes from the flat fields */
  grammarSchemaVersion?: GrammarSchemaVersion;
  grammarContract?: UniversalWordContract;
};

const INPUT_TYPE_ENUM: Schema = {
  type: Type.STRING,
  format: "enum",
  enum: ["word", "sentence", "multiple"],
  description: "Classification of the selection",
};

const examplePairSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    source: {
      type: Type.STRING,
      description: "Example in source language",
    },
    target: {
      type: Type.STRING,
      description: "Translation or gloss in learner target language",
    },
    isFigurative: {
      type: Type.BOOLEAN,
      description:
        "True only for a figurative/metaphorical use of the word. If the word has a common figurative use, include exactly one such example as the final examples item.",
    },
  },
  required: ["source", "target", "isFigurative"],
};

const breakdownPartSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    label: {
      type: Type.STRING,
      nullable: true,
      description:
        "Short grammatical role in LEARNER language (e.g. Subject)",
    },
    span: {
      type: Type.STRING,
      nullable: true,
      description:
        "Exact contiguous substring copied from original (SOURCE language)",
    },
    segmentTranslation: {
      type: Type.STRING,
      nullable: true,
      description:
        "How this span is naturally expressed in the learner (target) language—short phrase or word, for UI tooltip",
    },
    gloss: {
      type: Type.STRING,
      nullable: true,
      description:
        "Brief grammatical or contextual explanation in LEARNER language for tooltip",
    },
  },
  required: ["label", "span", "segmentTranslation", "gloss"],
};

const breakdownObjectSchema: Schema = {
  type: Type.OBJECT,
  description:
    "TYPE sentence: ordered segments covering original left-to-right; TYPE word/multiple: { parts: [] }",
  properties: {
    parts: {
      type: Type.ARRAY,
      items: breakdownPartSchema,
    },
  },
  required: ["parts"],
};

const analysisObjectSchema: Schema = {
  type: Type.OBJECT,
  description:
    "Fill fields per inputType; use empty string or empty arrays when not applicable",
  properties: {
    meaning: {
      type: Type.STRING,
      nullable: true,
      description: "TYPE word: meaning in learner language; else empty",
    },
    grammar: {
      type: Type.STRING,
      nullable: true,
      description:
        "TYPE word: POS, article, register in learner language. TYPE sentence: always \"\" (use breakdown.parts[].gloss for per-segment notes). TYPE multiple: usually \"\".",
    },
    synonyms: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "TYPE word: **near-synonyms** — SOURCE-language words/phrases close in meaning to the headword in this sense (overlapping use; not required to be strict interchangeable synonyms). Same script as original; never learner-language glosses; else []",
    },
    collocations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "TYPE word: authentic multi-word collocations in SOURCE only (e.g. English headword → English phrases). Do not translate list items to learner language; else []",
    },
    antonyms: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "TYPE word: opposite/contrast lexical items in SOURCE language only; else []",
    },
    breakdown: breakdownObjectSchema,
    variation: {
      type: Type.STRING,
      nullable: true,
      description:
        "TYPE sentence: one paraphrase or alternative wording in SOURCE language that keeps the same meaning; else empty",
    },
  },
  required: [
    "meaning",
    "grammar",
    "synonyms",
    "collocations",
    "antonyms",
    "breakdown",
    "variation",
  ],
};

/** Root schema for Gemini `responseSchema` */
export function buildLearnerAnalysisResponseSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      inputType: INPUT_TYPE_ENUM,
      original: {
        type: Type.STRING,
        description: "Verbatim user selection",
      },
      targetLanguage: {
        type: Type.STRING,
        description: "ISO code; must match server value",
      },
      sourceLanguage: {
        type: Type.STRING,
        description:
          "Detected SOURCE language as ISO 639-1 lowercase (e.g. en, de, tr, fr). Must match the actual language of the selection.",
      },
      sourceLanguageName: {
        type: Type.STRING,
        nullable: true,
        description:
          "Detected SOURCE language name in its usual native or standard form (e.g. English, Türkçe, español, Deutsch)",
      },
      targetLanguageName: {
        type: Type.STRING,
        nullable: true,
        description:
          "Name of the learner (target) language as native speakers write it; must match targetLanguage (e.g. tr → Türkçe, en → English, de → Deutsch)",
      },
      analysis: analysisObjectSchema,
      translation: {
        type: Type.STRING,
        nullable: true,
        description:
          "Fluent idiomatic rendering in learner language—not word-for-word. sentence/multiple: full natural text. word: optional one-line natural gloss or empty. Never unnatural calques.",
      },
      sourcePronunciation: {
        type: Type.STRING,
        nullable: true,
        description:
          'TYPE word only: pronunciation of the headword in the SOURCE language (not learner language). Use IPA or conventional phonetics, wrapped in slashes, e.g. /ˈfæmɪli/ (English), /ʃɑːˈpɛl/ (French). TYPE sentence or multiple: always "".',
      },
      examples: {
        type: Type.ARRAY,
        items: examplePairSchema,
        description: "TYPE word: ~2 examples; other types may be empty",
      },
    },
    required: [
      "inputType",
      "original",
      "targetLanguage",
      "sourceLanguage",
      "sourceLanguageName",
      "targetLanguageName",
      "analysis",
      "translation",
      "sourcePronunciation",
      "examples",
    ],
  } satisfies Schema;
}

function toStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  return typeof v === "string" ? v : String(v);
}

function toStrArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string");
}

function normalizeBreakdown(v: unknown): SentenceBreakdown {
  if (typeof v === "string") return { parts: [] };
  if (typeof v !== "object" || v === null) return { parts: [] };
  const b = v as Record<string, unknown>;
  const raw = Array.isArray(b.parts) ? b.parts : [];
  const parts: BreakdownPart[] = raw.map((item) => {
    if (typeof item !== "object" || item === null) {
      return { label: "", span: "", segmentTranslation: "", gloss: "" };
    }
    const p = item as Record<string, unknown>;
    return {
      label: toStr(p.label),
      span: toStr(p.span),
      segmentTranslation: toStr(p.segmentTranslation),
      gloss: toStr(p.gloss),
    };
  });
  return { parts };
}

const INPUT_TYPES = new Set<TutorInputType>(["word", "sentence", "multiple"]);

/**
 * Coerce Gemini nulls and missing keys; then validate with isLearnerAnalysisJson.
 */
export function normalizeLearnerAnalysisPayload(input: unknown): unknown {
  if (typeof input !== "object" || input === null) return input;
  const o = input as Record<string, unknown>;
  const out: Record<string, unknown> = { ...o };

  let it = o.inputType;
  if (typeof it === "string") {
    const t = it.trim().toLowerCase();
    if (t === "words") it = "word";
    else it = t;
    out.inputType = it;
  }

  out.original = toStr(o.original);
  out.targetLanguage = toStr(o.targetLanguage);
  out.sourceLanguage = toStr(o.sourceLanguage).trim().toLowerCase();
  out.sourceLanguageName = toStr(o.sourceLanguageName).trim();
  out.targetLanguageName = toStr(o.targetLanguageName).trim();
  out.translation = toStr(o.translation);
  out.sourcePronunciation = toStr(o.sourcePronunciation);

  const analysisIn = o.analysis;
  const a: Record<string, unknown> =
    typeof analysisIn === "object" && analysisIn !== null
      ? { ...(analysisIn as Record<string, unknown>) }
      : {};

  out.analysis = {
    meaning: toStr(a.meaning),
    grammar: toStr(a.grammar),
    synonyms: toStrArray(a.synonyms),
    collocations: toStrArray(a.collocations),
    antonyms: toStrArray(a.antonyms),
    breakdown: normalizeBreakdown(a.breakdown),
    variation: toStr(a.variation),
  };

  const ex = Array.isArray(o.examples) ? o.examples : [];
  out.examples = ex.map((item) => {
    if (typeof item !== "object" || item === null) {
      return { source: "", target: "" };
    }
    const e = item as Record<string, unknown>;
    return {
      source: toStr(e.source),
      target: toStr(e.target),
      isFigurative: Boolean(e.isFigurative),
    };
  });

  const gsv = o.grammarSchemaVersion;
  if (gsv === 1 || gsv === 2) {
    out.grammarSchemaVersion = gsv;
  }
  if (o.grammarContract !== undefined && typeof o.grammarContract === "object") {
    out.grammarContract = o.grammarContract as UniversalWordContract;
  }

  return out;
}

function isBreakdownPart(x: unknown): x is BreakdownPart {
  if (typeof x !== "object" || x === null) return false;
  const p = x as Record<string, unknown>;
  return (
    typeof p.label === "string" &&
    typeof p.span === "string" &&
    typeof p.segmentTranslation === "string" &&
    typeof p.gloss === "string"
  );
}

function isBreakdownShape(x: unknown): x is SentenceBreakdown {
  if (typeof x !== "object" || x === null) return false;
  const b = x as Record<string, unknown>;
  return Array.isArray(b.parts) && b.parts.every(isBreakdownPart);
}

function isAnalysisShape(x: unknown): x is LearnerAnalysisJson["analysis"] {
  if (typeof x !== "object" || x === null) return false;
  const a = x as Record<string, unknown>;
  return (
    typeof a.meaning === "string" &&
    typeof a.grammar === "string" &&
    Array.isArray(a.synonyms) &&
    a.synonyms.every((s) => typeof s === "string") &&
    Array.isArray(a.collocations) &&
    a.collocations.every((s) => typeof s === "string") &&
    Array.isArray(a.antonyms) &&
    a.antonyms.every((s) => typeof s === "string") &&
    isBreakdownShape(a.breakdown) &&
    typeof a.variation === "string"
  );
}

function isExamplePair(
  x: unknown,
): x is { source: string; target: string; isFigurative?: boolean } {
  if (typeof x !== "object" || x === null) return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.source === "string" &&
    typeof e.target === "string" &&
    (e.isFigurative === undefined || typeof e.isFigurative === "boolean")
  );
}

export function isLearnerAnalysisJson(
  parsed: unknown,
): parsed is LearnerAnalysisJson {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;

  if (typeof o.inputType !== "string" || !INPUT_TYPES.has(o.inputType as TutorInputType)) {
    return false;
  }
  if (typeof o.original !== "string") return false;
  if (typeof o.targetLanguage !== "string") return false;
  if (
    typeof o.sourceLanguage !== "string" ||
    o.sourceLanguage.trim().length < 2
  ) {
    return false;
  }
  if (
    typeof o.sourceLanguageName !== "string" ||
    o.sourceLanguageName.trim().length === 0
  ) {
    return false;
  }
  if (
    typeof o.targetLanguageName !== "string" ||
    o.targetLanguageName.trim().length === 0
  ) {
    return false;
  }
  if (!isAnalysisShape(o.analysis)) return false;
  if (typeof o.translation !== "string") return false;
  if (typeof o.sourcePronunciation !== "string") return false;
  if (!Array.isArray(o.examples) || !o.examples.every(isExamplePair)) {
    return false;
  }
  return true;
}
