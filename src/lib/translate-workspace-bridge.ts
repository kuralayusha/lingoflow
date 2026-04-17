import { dictionaryPayloadToLearnerAnalysis } from "@/lib/dictionary-bridge";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import type { TranslateApiResponse } from "@/lib/translate-prompts/types";

export type TranslateHttpSuccess = TranslateApiResponse & {
  ok: true;
  fromCache?: boolean;
  legacyWordCache?: boolean;
};

export function isTranslateHttpSuccess(j: unknown): j is TranslateHttpSuccess {
  if (typeof j !== "object" || j === null) return false;
  const o = j as Record<string, unknown>;
  if (o.ok !== true) return false;
  const k = o.kind;
  if (k !== "paragraph" && k !== "sentence" && k !== "phrase" && k !== "word") {
    return false;
  }
  return (
    typeof o.sourceLang === "string" &&
    typeof o.targetLang === "string" &&
    typeof o.data === "object" &&
    o.data !== null
  );
}

function langNames(source: string, target: string): {
  sourceLanguageName: string;
  targetLanguageName: string;
} {
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "language" });
    return {
      sourceLanguageName: dn.of(source) ?? source,
      targetLanguageName: dn.of(target) ?? target,
    };
  } catch {
    return { sourceLanguageName: source, targetLanguageName: target };
  }
}

/** Workspace kartları hâlâ LearnerAnalysisJson beklediği için API v2 yanıtını dönüştürür. */
export function translateApiResponseToLearner(
  selectedText: string,
  res: TranslateHttpSuccess,
): LearnerAnalysisJson {
  const { sourceLanguageName, targetLanguageName } = langNames(
    res.sourceLang,
    res.targetLang,
  );
  const base = {
    original: selectedText,
    targetLanguage: res.targetLang,
    sourceLanguage: res.sourceLang,
    sourceLanguageName,
    targetLanguageName,
    sourcePronunciation: "",
    examples: [] as { source: string; target: string }[],
  };

  if (res.kind === "word") {
    return dictionaryPayloadToLearnerAnalysis(res.data, {
      original: selectedText,
      targetLanguage: res.targetLang,
      sourceLanguage: res.sourceLang,
    });
  }

  if (res.kind === "paragraph") {
    const p = res.data;
    return {
      ...base,
      inputType: "multiple",
      translation: p.translation,
      analysis: {
        meaning: p.sentences.map((s) => s.text).join(" | "),
        grammar: "",
        synonyms: [],
        collocations: [],
        antonyms: [],
        breakdown: { parts: [] },
        variation: "",
      },
    };
  }

  if (res.kind === "sentence") {
    const s = res.data;
    return {
      ...base,
      inputType: "sentence",
      translation: s.translation,
      analysis: {
        meaning: "",
        grammar: s.falseFriendsWarning?.trim() ?? "",
        synonyms: [],
        collocations: [],
        antonyms: [],
        breakdown: {
          parts: s.breakdown.parts.map((part) => ({
            label: part.roleLabel?.trim() || part.udType,
            span: part.originalSpan,
            segmentTranslation: part.segmentTranslations[0] ?? "",
            gloss: part.gloss,
          })),
        },
        variation: "",
      },
    };
  }

  /* phrase */
  const ph = res.data;
  return {
    ...base,
    inputType: "sentence",
    translation: ph.idiomaticTranslation,
    analysis: {
      meaning: [
        ph.literalTranslation,
        ph.meta.register,
        ph.meta.emotionalTone,
        ph.meta.usageContext,
      ]
        .filter(Boolean)
        .join("\n\n"),
      grammar: [ph.breakdown.tenseAndConjugation, ph.breakdown.prepositionsOrCases]
        .filter(Boolean)
        .join("\n"),
      synonyms: [],
      collocations: [],
      antonyms: [],
      breakdown: {
        parts: ph.breakdown.parts.map((part) => ({
          label: part.udType,
          span: part.originalSpan,
          segmentTranslation: part.segmentTranslations[0] ?? "",
          gloss: part.gloss,
        })),
      },
      variation: ph.falseFriendsWarning?.trim() ?? "",
    },
  };
}
