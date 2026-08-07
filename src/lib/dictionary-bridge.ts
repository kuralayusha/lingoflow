import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import type { UniversalWordContract } from "@/lib/translate-prompts/grammar-contract";
import {
  isUniversalWordContract,
  normalizeUniversalWordPayload,
} from "@/lib/translate-prompts/universal-word";
import {
  isDictionaryAnalysisPayload,
  normalizeDictionaryPayload,
} from "@/lib/translate-prompts/dictionary-word";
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

function formatUniversalSenseAlternativesPlain(
  rows: UniversalWordContract["semantics"]["senseAlternativesByPos"],
): string {
  if (!rows.length) return "";
  return rows
    .map((r) => `${r.pos}\n${r.translation}`)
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

/** Eski düz sözlük satırı → evrensel sözleşme (önbellek / geçmiş uyumu). */
export function legacyDictionaryPayloadToUniversal(
  dict: DictionaryAnalysisPayload,
): UniversalWordContract {
  const infl =
    dict.inflections.length > 0
      ? dict.inflections.map((row) => {
          const note = row.grammarNoteSource.trim();
          const label =
            note.length > 0 ? note.split(/[,;]/)[0]?.trim().slice(0, 48) || "FORM" : "FORM";
          return {
            form: row.form,
            label,
            isIrregular: /irregular|düzensiz|unregelm/i.test(row.grammarNoteSource),
            aspect: null,
            glossInTarget: row.glossInTarget,
            grammarNoteSource: row.grammarNoteSource,
          };
        })
      : null;

  return {
    grammarSchemaVersion: 2,
    metadata: {
      typologyTag: "FUSIONAL",
      scriptDirection: "ltr",
      pos: dict.udHeadCategory,
    },
    lemma: {
      term: dict.lemma,
      isLemma: dict.isLemmaSurface,
    },
    morphology: {
      parts: null,
      inflections: infl,
      genderInfo: null,
      tone: null,
      rootSystem: null,
    },
    semantics: {
      directTranslation: dict.directTranslation,
      explanationTarget: dict.meaningExplanationTarget,
      register: "INFORMAL",
      senseAlternativesByPos: dict.senseAlternativesByPos.map((s) => ({
        pos: s.pos,
        translation: s.glossesInTarget.join(" · "),
      })),
      collocations: [],
    },
    pronunciation: {
      ipa: dict.pronunciationRule,
    },
    synonyms: dict.synonyms.slice(0, 5),
    antonyms: dict.antonyms.slice(0, 5),
    examples: dict.examples.slice(0, 6).map((e) => ({
      source: e.source,
      target: e.target,
      isFigurative: e.isFigurative,
    })),
    falseFriendsWarning: dict.falseFriendsWarning ?? "",
  };
}

/**
 * Ham AI / önbellek gövdesi → UniversalWordContract (yeni şema veya eski sözlük).
 */
export function coerceWordAnalysisPayload(raw: unknown): UniversalWordContract | null {
  const u = normalizeUniversalWordPayload(raw);
  if (isUniversalWordContract(u)) return u;
  const dictNorm = normalizeDictionaryPayload(raw);
  if (!isDictionaryAnalysisPayload(dictNorm)) return null;
  return legacyDictionaryPayloadToUniversal(dictNorm);
}

/** Kelime önbelleği satırından API kelime gövdesi — her zaman v2 universal */
export function learnerJsonToUniversalWordContract(
  learner: LearnerAnalysisJson,
): UniversalWordContract {
  const ext = learner as LearnerAnalysisJson & {
    grammarContract?: UniversalWordContract;
    grammarSchemaVersion?: number;
  };
  if (ext.grammarContract && isUniversalWordContract(ext.grammarContract)) {
    const normalized = normalizeUniversalWordPayload(ext.grammarContract);
    return isUniversalWordContract(normalized)
      ? normalized
      : ext.grammarContract;
  }
  return legacyDictionaryPayloadToUniversal(
    learnerWordToLegacyDictionaryPayload(learner),
  );
}

/** Eski kelime önbelleği (LearnerAnalysisJson) → düz sözlük şeması (test / araçlar). */
export function learnerWordToLegacyDictionaryPayload(
  learner: LearnerAnalysisJson,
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
      isFigurative: Boolean(e.isFigurative),
    })),
    falseFriendsWarning: "",
  };
}

/** @deprecated Yerine learnerJsonToUniversalWordContract kullanın (uzantı genelde universal bekler). */
export function learnerWordToDictionaryPayload(
  learner: LearnerAnalysisJson,
): DictionaryAnalysisPayload {
  return learnerWordToLegacyDictionaryPayload(learner);
}

export function grammarContractToLearnerAnalysis(
  uc: UniversalWordContract,
  input: {
    original: string;
    targetLanguage: string;
    sourceLanguage: string;
  },
): LearnerAnalysisJson {
  const uiLocale = input.targetLanguage;
  const meaning =
    uc.semantics.explanationTarget.trim() ||
    formatUniversalSenseAlternativesPlain(uc.semantics.senseAlternativesByPos);
  return {
    inputType: "word",
    original: input.original,
    targetLanguage: input.targetLanguage,
    sourceLanguage: input.sourceLanguage,
    sourceLanguageName: langDisplay(input.sourceLanguage, uiLocale),
    targetLanguageName: langDisplay(input.targetLanguage, uiLocale),
    grammarSchemaVersion: 2,
    grammarContract: uc,
    analysis: {
      meaning,
      grammar: `${uc.metadata.typologyTag} · ${uc.metadata.pos}${uc.lemma.isLemma ? "" : " · inflected"}`,
      synonyms: uc.synonyms,
      collocations: uc.semantics.collocations,
      antonyms: uc.antonyms,
      breakdown: { parts: [] },
      variation: "",
    },
    translation: uc.semantics.directTranslation,
    sourcePronunciation: uc.pronunciation.ipa,
    examples: uc.examples.map((e) => ({
      source: e.source,
      target: e.target,
      isFigurative: e.isFigurative,
    })),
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
  return grammarContractToLearnerAnalysis(
    legacyDictionaryPayloadToUniversal(dict),
    input,
  );
}

export function wordPayloadToLearnerAnalysis(
  payload: UniversalWordContract | DictionaryAnalysisPayload,
  input: {
    original: string;
    targetLanguage: string;
    sourceLanguage: string;
  },
): LearnerAnalysisJson {
  if (isUniversalWordContract(payload)) {
    return grammarContractToLearnerAnalysis(payload, input);
  }
  return dictionaryPayloadToLearnerAnalysis(payload, input);
}
