import type { GeminiUsageSnapshot } from "@/lib/ai-token-consumption";
import {
  normalizeParagraphPayload,
  normalizePhrasePayload,
  normalizeSentencePayload,
  normalizeUniversalWordPayload,
} from "@/lib/translate-prompts";
import type { TranslateContentType } from "@/lib/translate-prompts/types";
import type { TranslateSkillId } from "./skills";

export type SkillRunResult = {
  skillId: TranslateSkillId;
  ok: boolean;
  data: unknown;
  usage: GeminiUsageSnapshot | null;
  error?: string;
};

function asRecord(v: unknown): Record<string, unknown> | null {
  if (typeof v !== "object" || v === null) return null;
  return v as Record<string, unknown>;
}

/**
 * Merge parallel skill payloads into the nested analysis object expected by
 * `/api/translate` persistence (same shapes as unified nested branches).
 */
export function aggregateSkillResults(
  contentType: TranslateContentType,
  results: SkillRunResult[],
): { nested: unknown; missingRequired: string[] } {
  const byId = new Map<TranslateSkillId, SkillRunResult>();
  for (const r of results) byId.set(r.skillId, r);

  const missingRequired: string[] = [];

  if (contentType === "paragraph") {
    const tr = byId.get("translate");
    if (!tr?.ok) {
      missingRequired.push("translate");
      return { nested: null, missingRequired };
    }
    return {
      nested: normalizeParagraphPayload(tr.data),
      missingRequired,
    };
  }

  if (contentType === "sentence") {
    const tr = byId.get("translate");
    if (!tr?.ok) {
      missingRequired.push("translate");
      return { nested: null, missingRequired };
    }
    const t = asRecord(tr.data) ?? {};
    const bd = asRecord(byId.get("breakdown")?.data);
    const fp = asRecord(byId.get("fixed_phrases")?.data);
    const merged = {
      translation: t.translation ?? "",
      falseFriendsWarning: t.falseFriendsWarning ?? "",
      breakdown: bd?.breakdown ?? { parts: [] },
      fixedPhrases: fp?.fixedPhrases ?? [],
    };
    return {
      nested: normalizeSentencePayload(merged),
      missingRequired,
    };
  }

  if (contentType === "phrase") {
    const tr = byId.get("translate");
    if (!tr?.ok) {
      missingRequired.push("translate");
      return { nested: null, missingRequired };
    }
    const t = asRecord(tr.data) ?? {};
    const bd = asRecord(byId.get("breakdown")?.data);
    const meta = asRecord(byId.get("phrase_meta")?.data);
    const parts =
      asRecord(bd?.breakdown)?.parts ??
      (Array.isArray(asRecord(bd)?.parts) ? asRecord(bd)?.parts : []);
    const merged = {
      idiomaticTranslation: t.idiomaticTranslation ?? "",
      literalTranslation: t.literalTranslation ?? "",
      falseFriendsWarning: t.falseFriendsWarning ?? "",
      meta: meta?.meta ?? {
        register: "",
        emotionalTone: "",
        usageContext: "",
      },
      breakdown: {
        parts: parts ?? [],
        tenseAndConjugation: String(meta?.tenseAndConjugation ?? ""),
        prepositionsOrCases: String(meta?.prepositionsOrCases ?? ""),
      },
    };
    return {
      nested: normalizePhrasePayload(merged),
      missingRequired,
    };
  }

  /** word */
  const sem = byId.get("word_semantics");
  if (!sem?.ok) {
    missingRequired.push("word_semantics");
    return { nested: null, missingRequired };
  }
  const s = asRecord(sem.data) ?? {};
  const morph = asRecord(byId.get("word_morphology")?.data);
  const lex = asRecord(byId.get("word_lexicon")?.data);
  const semantics = asRecord(s.semantics) ?? {};
  const lexCollocations = Array.isArray(lex?.collocations)
    ? lex.collocations
    : null;
  const semCollocations = Array.isArray(semantics.collocations)
    ? semantics.collocations
    : [];

  const merged = {
    grammarSchemaVersion: s.grammarSchemaVersion ?? 2,
    metadata: s.metadata,
    lemma: s.lemma,
    semantics: {
      ...semantics,
      collocations:
        lexCollocations && lexCollocations.length > 0
          ? lexCollocations
          : semCollocations,
    },
    morphology: morph?.morphology ?? {
      parts: null,
      inflections: null,
      genderInfo: null,
      tone: null,
      rootSystem: null,
    },
    pronunciation: lex?.pronunciation ?? { ipa: "" },
    synonyms: Array.isArray(lex?.synonyms) ? lex.synonyms : [],
    antonyms: Array.isArray(lex?.antonyms) ? lex.antonyms : [],
    examples: Array.isArray(lex?.examples) ? lex.examples : [],
    falseFriendsWarning: s.falseFriendsWarning ?? "",
  };

  return {
    nested: normalizeUniversalWordPayload(merged),
    missingRequired,
  };
}

export function sumUsageSnapshots(
  snapshots: (GeminiUsageSnapshot | null | undefined)[],
): {
  promptTokenCount: number;
  candidatesTokenCount: number;
  cachedContentTokenCount: number;
  thoughtTokenCount: number;
  hasThoughtTokens: boolean;
  last: GeminiUsageSnapshot | null;
} {
  let promptTokenCount = 0;
  let candidatesTokenCount = 0;
  let cachedContentTokenCount = 0;
  let thoughtTokenCount = 0;
  let hasThoughtTokens = false;
  let last: GeminiUsageSnapshot | null = null;
  for (const u of snapshots) {
    if (!u) continue;
    promptTokenCount += u.promptTokenCount;
    candidatesTokenCount += u.candidatesTokenCount;
    cachedContentTokenCount += u.cachedContentTokenCount;
    if (typeof u.thoughtTokenCount === "number") {
      thoughtTokenCount += u.thoughtTokenCount;
      hasThoughtTokens = true;
    }
    last = u;
  }
  return {
    promptTokenCount,
    candidatesTokenCount,
    cachedContentTokenCount,
    thoughtTokenCount,
    hasThoughtTokens,
    last,
  };
}
