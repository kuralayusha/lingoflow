import type { TranslateContentType } from "@/lib/translate-prompts/types";

/**
 * Fixed skill ids the chef may return. Server filters unknowns and
 * drops skills that do not apply to the classified content_type.
 */
export const TRANSLATE_SKILL_IDS = [
  "translate",
  "breakdown",
  "fixed_phrases",
  "phrase_meta",
  "word_semantics",
  "word_morphology",
  "word_lexicon",
] as const;

export type TranslateSkillId = (typeof TRANSLATE_SKILL_IDS)[number];

const SKILL_SET = new Set<string>(TRANSLATE_SKILL_IDS);

export function isTranslateSkillId(v: unknown): v is TranslateSkillId {
  return typeof v === "string" && SKILL_SET.has(v);
}

/** Skills allowed per content_type (chef must not request outside this set). */
export const SKILLS_BY_CONTENT_TYPE: Record<
  TranslateContentType,
  readonly TranslateSkillId[]
> = {
  paragraph: ["translate"],
  sentence: ["translate", "breakdown", "fixed_phrases"],
  phrase: ["translate", "breakdown", "phrase_meta"],
  word: ["word_semantics", "word_morphology", "word_lexicon"],
};

/** Defaults when chef omits skills or returns an empty list. */
export function defaultSkillsForContentType(
  contentType: TranslateContentType,
): TranslateSkillId[] {
  return [...SKILLS_BY_CONTENT_TYPE[contentType]];
}

/**
 * Intersect chef's list with the allow-list for content_type.
 * Preserves chef order; appends any missing defaults so UI still gets core fields.
 */
export function resolveSkillsForContentType(
  contentType: TranslateContentType,
  requested: unknown,
): TranslateSkillId[] {
  const allowed = new Set(SKILLS_BY_CONTENT_TYPE[contentType]);
  const fromChef: TranslateSkillId[] = [];
  if (Array.isArray(requested)) {
    for (const item of requested) {
      if (isTranslateSkillId(item) && allowed.has(item) && !fromChef.includes(item)) {
        fromChef.push(item);
      }
    }
  }
  if (fromChef.length === 0) {
    return defaultSkillsForContentType(contentType);
  }
  /** Always ensure primary translate / word_semantics runs when applicable. */
  const required: TranslateSkillId[] =
    contentType === "word"
      ? ["word_semantics"]
      : contentType === "paragraph" ||
          contentType === "sentence" ||
          contentType === "phrase"
        ? ["translate"]
        : [];
  const out = [...fromChef];
  for (const r of required) {
    if (allowed.has(r) && !out.includes(r)) out.unshift(r);
  }
  return out;
}

/** Gemini context-cache `mode` column value for a skill (or chef / photo chef). */
export function multiAgentCacheMode(
  skillOrChef: TranslateSkillId | "chef" | "photo_chef",
): string {
  return `ma_${skillOrChef}`;
}
