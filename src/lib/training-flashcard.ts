import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { isLearnerAnalysisJson } from "@/lib/learner-analysis";
import { normalizeSourceLangCode } from "@/lib/word-analysis-store";

export const FLASHCARD_POOL_SIZE = 10;

export const MASTERY_KNOWN_DELTA = 5;
export const MASTERY_UNKNOWN_DELTA = 8;
export const MASTERY_MASTERED_THRESHOLD = 95;
/** Global’den “biliyorum” ile yeni takip */
export const MASTERY_INITIAL_KNOWN_GLOBAL = 80;
/** Global’den “bilmiyorum” ile yeni takip */
export const MASTERY_INITIAL_UNKNOWN_GLOBAL = 20;

export type PoolSource = "library" | "global";

export type FlashcardAnswer = "known" | "unknown";

export type TrainingSessionSummaryItem = {
  word_analysis_id: string;
  was_tracked: boolean;
  answer: FlashcardAnswer;
  mastery_before: number | null;
  mastery_after: number | null;
};

export function isWordAnalysisRow(
  meaningJson: unknown,
): meaningJson is LearnerAnalysisJson {
  return isLearnerAnalysisJson(meaningJson) && meaningJson.inputType === "word";
}

export type FlashcardCardPayload = {
  wordAnalysisId: string;
  term: string;
  frontText: string;
  back: {
    translation: string;
    meaning: string;
    grammar: string;
    sourcePronunciation: string;
  };
};

export function toFlashcardCardPayload(
  wordAnalysisId: string,
  term: string,
  meaningJson: unknown,
): FlashcardCardPayload | null {
  if (!isWordAnalysisRow(meaningJson)) return null;
  const j = meaningJson;
  return {
    wordAnalysisId,
    term,
    frontText: j.original || term,
    back: {
      translation: j.translation ?? "",
      meaning: j.analysis?.meaning ?? "",
      grammar: j.analysis?.grammar ?? "",
      sourcePronunciation: j.sourcePronunciation ?? "",
    },
  };
}

/** Kütüphane havuzu: düşük mastery + eski tekrar → daha yüksek ağırlık */
export function libraryCandidateWeight(
  masteryScore: number,
  lastReviewedAt: string | null,
): number {
  const m = Math.max(0, Math.min(100, masteryScore));
  const base = 100 - m + 0.5;
  let days = 14;
  if (lastReviewedAt) {
    const t = new Date(lastReviewedAt).getTime();
    if (!Number.isNaN(t)) {
      days = Math.max(
        0,
        (Date.now() - t) / 86_400_000,
      );
    }
  }
  const timeBoost = 1 + Math.min(days, 60) / 30;
  return base * timeBoost;
}

export function weightedSampleWithoutReplacement<T>(
  items: T[],
  weightFn: (item: T) => number,
  k: number,
): T[] {
  const pool = [...items];
  const out: T[] = [];
  const n = Math.min(k, pool.length);
  for (let i = 0; i < n; i += 1) {
    const weights = pool.map((it) => Math.max(0, weightFn(it)));
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum <= 0) {
      const idx = Math.floor(Math.random() * pool.length);
      out.push(pool[idx]);
      pool.splice(idx, 1);
      continue;
    }
    let r = Math.random() * sum;
    let idx = 0;
    for (let j = 0; j < weights.length; j += 1) {
      r -= weights[j];
      if (r <= 0) {
        idx = j;
        break;
      }
    }
    out.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return out;
}

export type MasteryApplyResult = {
  mastery_after: number;
  status: "learning" | "mastered";
  was_tracked: boolean;
  mastery_before: number | null;
};

export function computeMasteryAfterAnswer(args: {
  hadTrackedRow: boolean;
  mastery_before: number | null;
  answer: FlashcardAnswer;
}): MasteryApplyResult {
  const { hadTrackedRow, mastery_before, answer } = args;

  if (!hadTrackedRow) {
    if (answer === "known") {
      const after = MASTERY_INITIAL_KNOWN_GLOBAL;
      return {
        mastery_after: after,
        status: after >= MASTERY_MASTERED_THRESHOLD ? "mastered" : "learning",
        was_tracked: false,
        mastery_before: null,
      };
    }
    const after = MASTERY_INITIAL_UNKNOWN_GLOBAL;
    return {
      mastery_after: after,
      status: "learning",
      was_tracked: false,
      mastery_before: null,
    };
  }

  const before = mastery_before ?? 0;
  if (answer === "known") {
    const after = Math.min(100, before + MASTERY_KNOWN_DELTA);
    return {
      mastery_after: after,
      status: after >= MASTERY_MASTERED_THRESHOLD ? "mastered" : "learning",
      was_tracked: true,
      mastery_before: before,
    };
  }
  const after = Math.max(0, before - MASTERY_UNKNOWN_DELTA);
  return {
    mastery_after: after,
    status: "learning",
    was_tracked: true,
    mastery_before: before,
  };
}

export function normalizeLangParam(code: string): string {
  return normalizeSourceLangCode(code);
}
