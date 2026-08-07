import type { TranslateContentType } from "@/lib/translate-prompts/types";
import {
  SKILLS_BY_CONTENT_TYPE,
  type TranslateSkillId,
} from "./skills";

/**
 * UI section ids for server agent→section logging (`log.ts`).
 * Maps skills to surface cards the learner sees in the final envelope.
 */
export type SkillUiSectionId =
  | "translation"
  | "literal"
  | "context"
  | "breakdown"
  | "fixed_phrases"
  | "tense"
  | "prep"
  | "false_friends"
  | "pronunciation"
  | "morphemes"
  | "forms"
  | "tone"
  | "root"
  | "synonyms"
  | "antonyms"
  | "collocations"
  | "examples"
  | "paragraph_sentences";

/**
 * Which UI sections a skill may fill (content_type-aware for shared skills).
 * Note: phrase `literal` is folded into the Translation card (not a separate mount).
 * Log labels still mention Literal via {@link formatUiSectionLogLabels} extras.
 */
export const SKILL_UI_SECTIONS: Record<
  TranslateSkillId,
  (contentType: TranslateContentType) => readonly SkillUiSectionId[]
> = {
  translate: (ct) => {
    if (ct === "paragraph") return ["paragraph_sentences", "translation"];
    if (ct === "phrase") return ["translation", "false_friends"];
    if (ct === "sentence") return ["translation", "false_friends"];
    return ["translation"];
  },
  breakdown: () => ["breakdown"],
  fixed_phrases: () => ["fixed_phrases"],
  phrase_meta: () => ["context", "tense", "prep"],
  word_semantics: () => ["translation", "false_friends"],
  word_morphology: () => ["morphemes", "forms", "tone", "root"],
  word_lexicon: () => [
    "pronunciation",
    "synonyms",
    "antonyms",
    "collocations",
    "examples",
  ],
};

/**
 * Core sections that remain meaningful after skill soft-fail / empty payload
 * (used in server logs / planning helpers).
 */
export function isCoreSkeletonSection(
  contentType: TranslateContentType,
  section: SkillUiSectionId,
): boolean {
  switch (contentType) {
    case "paragraph":
      return section === "paragraph_sentences" || section === "translation";
    case "sentence":
      return section === "translation" || section === "breakdown";
    case "phrase":
      return (
        section === "translation" ||
        section === "breakdown" ||
        section === "context" ||
        section === "tense" ||
        section === "prep"
      );
    case "word":
      return section === "translation";
    default:
      return false;
  }
}

/**
 * Ordered unique UI sections expected for a skill list + content_type.
 * Falls back to default skills when `skills` is empty/unknown.
 * Alias: {@link resolveExpectedUiSections}.
 */
export function expectedUiSectionsForSkills(
  contentType: TranslateContentType,
  skills: readonly TranslateSkillId[] | null | undefined,
): SkillUiSectionId[] {
  const list =
    skills && skills.length > 0
      ? skills
      : [...SKILLS_BY_CONTENT_TYPE[contentType]];
  const out: SkillUiSectionId[] = [];
  const seen = new Set<SkillUiSectionId>();
  for (const skill of list) {
    const map = SKILL_UI_SECTIONS[skill];
    if (!map) continue;
    for (const sec of map(contentType)) {
      if (seen.has(sec)) continue;
      seen.add(sec);
      out.push(sec);
    }
  }
  return out;
}

/**
 * Chef `skills[]` → UI section ids for agent→section server logs.
 */
export function resolveExpectedUiSections(
  contentType: TranslateContentType,
  skills: readonly TranslateSkillId[] | null | undefined,
): SkillUiSectionId[] {
  return expectedUiSectionsForSkills(contentType, skills);
}

/** Human-readable labels for server / console logs (stable English). */
export const SKILL_UI_SECTION_LOG_LABEL: Record<SkillUiSectionId, string> = {
  translation: "Translation",
  literal: "Literal",
  context: "Context",
  breakdown: "Breakdown",
  fixed_phrases: "Phrases & collocations",
  tense: "Tense",
  prep: "Prepositions",
  false_friends: "false-friends",
  pronunciation: "Pronunciation",
  morphemes: "Morphemes",
  forms: "Word forms",
  tone: "Tone",
  root: "Root / pattern",
  synonyms: "Synonyms",
  antonyms: "Antonyms",
  collocations: "Collocations",
  examples: "Examples",
  paragraph_sentences: "Selection",
};

export function uiSectionsForSkill(
  skill: TranslateSkillId,
  contentType: TranslateContentType,
): readonly SkillUiSectionId[] {
  return SKILL_UI_SECTIONS[skill]?.(contentType) ?? [];
}

export function formatUiSectionLogLabels(
  sections: readonly SkillUiSectionId[],
): string[] {
  return sections.map((s) => SKILL_UI_SECTION_LOG_LABEL[s] ?? s);
}

/**
 * Log-facing labels for a skill (phrase translate still lists Literal even though
 * the UI folds it into the Translation card).
 */
export function formatSkillUiSectionLogLabels(
  skill: TranslateSkillId,
  contentType: TranslateContentType,
): string[] {
  const sections = [...uiSectionsForSkill(skill, contentType)];
  if (
    skill === "translate" &&
    contentType === "phrase" &&
    sections.includes("translation") &&
    !sections.includes("literal")
  ) {
    const i = sections.indexOf("translation");
    sections.splice(i + 1, 0, "literal");
  }
  return formatUiSectionLogLabels(sections);
}
