import type { Schema } from "@google/genai";
import { Type } from "@google/genai";

import {
  buildClassifyPromptStaticTasksSection,
  buildClassifyResponseSchema,
} from "@/lib/translate-prompts/classify";
import type { ClassifyResult, TranslateContentType } from "@/lib/translate-prompts/types";
import {
  SKILLS_BY_CONTENT_TYPE,
  TRANSLATE_SKILL_IDS,
  type TranslateSkillId,
} from "./skills";

const SKILL_ENUM: Schema = {
  type: Type.STRING,
  format: "enum",
  enum: [...TRANSLATE_SKILL_IDS],
};

export type ChefResult = ClassifyResult & {
  skills: TranslateSkillId[];
};

export function buildChefResponseSchema(): Schema {
  const classify = buildClassifyResponseSchema();
  return {
    type: Type.OBJECT,
    properties: {
      ...(classify.properties ?? {}),
      skills: {
        type: Type.ARRAY,
        items: SKILL_ENUM,
        description:
          "Ordered list of analysis skills to run for this selection. Only include skills that apply to content_type. Never invent skill names.",
      },
    },
    required: [
      "isValid",
      "source_lang",
      "content_type",
      "isPrivate",
      "skills",
    ],
  } satisfies Schema;
}

function skillCatalogLines(): string[] {
  return [
    "=== SKILL CATALOG (fixed ids only) ===",
    "paragraph → translate (full translation + UTF-16 sentence slices)",
    "sentence → translate, breakdown, fixed_phrases",
    "phrase → translate, breakdown, phrase_meta",
    "word → word_semantics, word_morphology, word_lexicon",
    "",
    "Skill meanings:",
    "- translate: main translation fields for paragraph/sentence/phrase",
    "- breakdown: UD-partitioned parts (sentence or phrase)",
    "- fixed_phrases: non-compositional idioms inside a sentence (else [])",
    "- phrase_meta: register / tone / usage + tense & prep notes for phrases",
    "- word_semantics: typology, lemma, semantics, false-friends",
    "- word_morphology: morphology block only (parts/inflections/tone/root)",
    "- word_lexicon: IPA, synonyms, antonyms, examples, collocations",
    "",
    "Selection rules:",
    "- If isValid is false, return skills: [].",
    "- Only emit skills allowed for the chosen content_type.",
    "- Omit skills that would be empty/irrelevant (e.g. no fixed_phrases when none exist — still OK to list fixed_phrases so the skill can return []).",
    "- Prefer the full default set for the content_type unless a skill is clearly useless.",
  ];
}

/**
 * Cacheable chef system instruction (target language is baked in for cache key).
 */
export function buildChefStaticInstruction(input: {
  targetLangCode: string;
  targetLangName: string;
}): string {
  return [
    "You are the LingoFlow translate CHEF (orchestrator).",
    "Output ONLY one JSON object matching the response schema. No markdown.",
    "Your job: classify the selection and choose which specialist skills must run.",
    "You do NOT produce translations or grammar analyses yourself.",
    "",
    `Learner TARGET UI language: ${input.targetLangName} (ISO ${input.targetLangCode}).`,
    "",
    buildClassifyPromptStaticTasksSection(),
    "",
    ...skillCatalogLines(),
    "",
    "content_type → allowed skills:",
    ...Object.entries(SKILLS_BY_CONTENT_TYPE).map(
      ([ct, skills]) => `- ${ct}: ${skills.join(", ")}`,
    ),
  ].join("\n");
}

export function buildChefDynamicPreamble(input: {
  sourceLangRanking: { lang: string; percent: number }[];
  preferredSourceLang?: string | null;
}): string {
  const lines: string[] = [
    "=== Classification + skill selection ===",
    "Classify the user selection, then list skills.",
  ];
  const pref =
    typeof input.preferredSourceLang === "string"
      ? input.preferredSourceLang.trim().toLowerCase().slice(0, 8)
      : "";
  if (pref.length >= 2) {
    lines.push(
      `FIXED DEFAULT SOURCE LANGUAGE: "${pref}" unless script is incompatible.`,
    );
  } else if (input.sourceLangRanking.length > 0) {
    lines.push(
      "Learner source-language priority (tie-breaker only):",
      JSON.stringify(input.sourceLangRanking),
    );
  }
  return lines.join("\n");
}

export function normalizeChefPayload(raw: unknown): ChefResult | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const ct = o.content_type;
  if (
    ct !== "paragraph" &&
    ct !== "sentence" &&
    ct !== "phrase" &&
    ct !== "word"
  ) {
    return null;
  }
  const skillsRaw = Array.isArray(o.skills) ? o.skills : [];
  const skills: TranslateSkillId[] = [];
  for (const s of skillsRaw) {
    if (
      typeof s === "string" &&
      (TRANSLATE_SKILL_IDS as readonly string[]).includes(s) &&
      !skills.includes(s as TranslateSkillId)
    ) {
      skills.push(s as TranslateSkillId);
    }
  }
  return {
    isValid: Boolean(o.isValid),
    source_lang: String(o.source_lang ?? "")
      .trim()
      .toLowerCase()
      .slice(0, 8),
    content_type: ct as TranslateContentType,
    isPrivate: Boolean(o.isPrivate),
    skills,
  };
}

export type PhotoChefResult = ChefResult & {
  extractedSourceText: string;
};

export function buildPhotoChefResponseSchema(): Schema {
  const chef = buildChefResponseSchema();
  return {
    type: Type.OBJECT,
    properties: {
      extractedSourceText: {
        type: Type.STRING,
        description:
          "Primary translatable text copied VERBATIM from the image. Empty string when no readable text.",
      },
      ...(chef.properties ?? {}),
    },
    required: [
      "extractedSourceText",
      "isValid",
      "source_lang",
      "content_type",
      "isPrivate",
      "skills",
    ],
  } satisfies Schema;
}

/**
 * Cacheable photo-chef system instruction (OCR + classify + skill pick).
 * Skills still run on extracted text afterward — chef does NOT translate.
 */
export function buildPhotoChefStaticInstruction(input: {
  targetLangCode: string;
  targetLangName: string;
}): string {
  return [
    "You are the LingoFlow translate PHOTO CHEF (orchestrator).",
    "Output ONLY one JSON object matching the response schema. No markdown.",
    "Your job: (1) READ the primary translatable text from the image into `extractedSourceText`, (2) classify it, (3) choose which specialist skills must run.",
    "You do NOT produce translations or grammar analyses yourself.",
    "",
    `Learner TARGET UI language: ${input.targetLangName} (ISO ${input.targetLangCode}).`,
    "",
    "=== IMAGE TEXT EXTRACTION ===",
    "- Copy the detected text VERBATIM into `extractedSourceText` — preserve script, casing, diacritics, punctuation.",
    "- Prefer the largest / most central / most prominent text block.",
    "- If multiple unrelated regions exist, choose the single most prominent one.",
    "- Turn hard line wraps inside the same paragraph into single spaces.",
    "- Set `extractedSourceText` to \"\" AND `isValid` to false (and skills: []) when:",
    "  • no readable text exists;",
    "  • only logos/icons/noise;",
    "  • text is illegible / too blurry.",
    "- After extraction, treat `extractedSourceText` AS IF it were the Selected text for classification + skill selection.",
    "",
    buildClassifyPromptStaticTasksSection(),
    "",
    ...skillCatalogLines(),
    "",
    "content_type → allowed skills:",
    ...Object.entries(SKILLS_BY_CONTENT_TYPE).map(
      ([ct, skills]) => `- ${ct}: ${skills.join(", ")}`,
    ),
  ].join("\n");
}

export function buildPhotoChefDynamicPreamble(input: {
  sourceLangRanking: { lang: string; percent: number }[];
  preferredSourceLang?: string | null;
}): string {
  const lines: string[] = [
    "=== Photo: extract + classify + skill selection ===",
    "Read the attached image, fill extractedSourceText, classify, then list skills.",
  ];
  const pref =
    typeof input.preferredSourceLang === "string"
      ? input.preferredSourceLang.trim().toLowerCase().slice(0, 8)
      : "";
  if (pref.length >= 2) {
    lines.push(
      `FIXED DEFAULT SOURCE LANGUAGE: "${pref}" unless script is incompatible.`,
    );
  } else if (input.sourceLangRanking.length > 0) {
    lines.push(
      "Learner source-language priority (tie-breaker only):",
      JSON.stringify(input.sourceLangRanking),
    );
  }
  return lines.join("\n");
}

export function normalizePhotoChefPayload(raw: unknown): PhotoChefResult | null {
  const chef = normalizeChefPayload(raw);
  if (!chef) return null;
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const extracted =
    typeof o.extractedSourceText === "string" ? o.extractedSourceText : "";
  return {
    ...chef,
    extractedSourceText: extracted,
  };
}
