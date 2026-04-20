import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import type {
  DictionaryAnalysisPayload,
  DictionarySenseAlternativesSection,
} from "@/lib/translate-prompts/types";

/** Kütüphane / eski UI için düz metin yedek. */
export function formatDictionarySenseAlternativesPlain(
  sections: DictionarySenseAlternativesSection[],
): string {
  if (!sections.length) return "";
  return sections
    .map((s) => {
      const line = s.glossesInTarget.join(" - ");
      return `${s.pos}\n${line}`;
    })
    .join("\n\n");
}

function langDisplay(code: string, uiLocale: string): string {
  const c = code.trim().toLowerCase().slice(0, 8);
  try {
    return new Intl.DisplayNames([uiLocale], { type: "language" }).of(c) ?? c;
  } catch {
    try {
      return new Intl.DisplayNames(["en"], { type: "language" }).of(c) ?? c;
    } catch {
      return c;
    }
  }
}

/** Eski kelime önbelleği (LearnerAnalysisJson) → yeni extension kelime şeması */
export function learnerWordToDictionaryPayload(
  learner: LearnerAnalysisJson,
  uiLocale = "en",
): DictionaryAnalysisPayload {
  const meaning = learner.analysis?.meaning?.trim() ?? "";
  return {
    pronunciationRule: learner.sourcePronunciation?.trim() ?? "",
    udHeadCategory: "X",
    directTranslation: learner.translation?.trim() || meaning,
    meaningExplanationTarget: meaning,
    senseAlternativesByPos: [],
    isLemmaSurface: true,
    lemma: learner.original?.trim() ?? "",
    inflections: [],
    synonyms: (learner.analysis?.synonyms ?? []).slice(0, 5),
    antonyms: (learner.analysis?.antonyms ?? []).slice(0, 5),
    examples: (learner.examples ?? []).slice(0, 6).map((e) => ({
      source: e.source,
      target: e.target,
    })),
    falseFriendsWarning: "",
  };
}

/** Yeni sözlük analizi → mevcut translate_word_analyses satırı (flashcard / topluluk uyumu) */
export function dictionaryPayloadToLearnerAnalysis(
  dict: DictionaryAnalysisPayload,
  input: {
    original: string;
    targetLanguage: string;
    sourceLanguage: string;
  },
): LearnerAnalysisJson {
  const uiLocale = input.targetLanguage;
  return {
    inputType: "word",
    original: input.original,
    targetLanguage: input.targetLanguage,
    sourceLanguage: input.sourceLanguage,
    sourceLanguageName: langDisplay(input.sourceLanguage, uiLocale),
    targetLanguageName: langDisplay(input.targetLanguage, uiLocale),
    analysis: {
      meaning:
        dict.meaningExplanationTarget.trim() ||
        formatDictionarySenseAlternativesPlain(dict.senseAlternativesByPos),
      grammar: `${dict.udHeadCategory}${dict.isLemmaSurface ? "" : " · inflected"}`,
      synonyms: dict.synonyms,
      collocations: [],
      antonyms: dict.antonyms,
      breakdown: { parts: [] },
      variation: "",
    },
    translation: dict.directTranslation,
    sourcePronunciation: dict.pronunciationRule,
    examples: dict.examples.map((e) => ({ source: e.source, target: e.target })),
  };
}
