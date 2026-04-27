import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { isLearnerAnalysisJson } from "@/lib/learner-analysis";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeMasteryAfterAnswer,
  libraryCandidateWeight,
  weightedSampleWithoutReplacement,
  normalizeLangParam,
} from "@/lib/training-flashcard";

export {
  computeMasteryAfterAnswer,
  libraryCandidateWeight,
  weightedSampleWithoutReplacement,
  normalizeLangParam,
};

export const QUIZ_POOL_SIZE = 10;
export const QUIZ_DISTRACTORS_COUNT = 3;

/** Minimum karakter uzunluğu — hem doğru cevap hem distractor için. */
const MIN_TERM_LEN = 3;

/**
 * Universal Dependencies POS etiketleri — fonksiyon kelimeleri (quiz için uygun değil).
 * Dil-bağımsız: İngilizce "the/and/of", Türkçe "ve/ile", Almanca "der/die", Japonca partikül,
 * hepsi bu etiketlere düşer.
 * Kaynak: https://universaldependencies.org/u/pos/
 */
const FUNCTION_WORD_POS: ReadonlySet<string> = new Set([
  "adp", // adposition (preposition, postposition)
  "aux", // auxiliary verb
  "cconj", // coordinating conjunction
  "conj", // (non-UD fallback bazı tagger'lar için)
  "det", // determiner
  "num", // numeral
  "part", // particle
  "pron", // pronoun
  "sconj", // subordinating conjunction
  "punct", // punctuation
  "sym", // symbol
  "x", // other
  "intj", // interjection
]);

/** POS biliniyorsa content-word mi? Bilinmiyorsa varsayılan olarak true (filtre yok). */
export function isContentWordPos(pos: string | null | undefined): boolean {
  if (!pos) return true;
  return !FUNCTION_WORD_POS.has(pos.trim().toLowerCase());
}

export type QuizQuestion = {
  questionId: string;
  wordAnalysisId: string;
  term: string;
  questionText: string;
  correctAnswer: string;
  options: string[];
  translation: string;
};

export type QuizSessionSummaryItem = {
  word_analysis_id: string;
  question_id: string;
  was_tracked: boolean;
  is_correct: boolean;
  selected_answer: string;
  correct_answer: string;
  mastery_before: number | null;
  mastery_after: number | null;
};

export function isWordAnalysisWordRow(
  meaningJson: unknown,
): meaningJson is LearnerAnalysisJson {
  return isLearnerAnalysisJson(meaningJson) && meaningJson.inputType === "word";
}

/**
 * Builds a fill-in-the-blank question from an example sentence.
 * Replaces the first occurrence of the term in the sentence with ___.
 * Returns null if the term cannot be located in the sentence.
 */
/**
 * Kelime fill-in-the-blank için uygun mu? Structural heuristikler (dil-bağımsız).
 * POS kontrolü `isContentWordPos` ile ayrıca yapılmalı.
 */
export function isQuizableTerm(term: string): boolean {
  const t = term.trim();
  if (!t) return false;
  if (/\s/.test(t)) return false; // single-word only
  if (/\d/.test(t)) return false; // no digits
  if (t.length < MIN_TERM_LEN) return false;
  return true;
}

export function buildQuestionFromExample(
  term: string,
  example: { source: string; target: string },
): { questionText: string; correctAnswer: string } | null {
  const { source } = example;
  if (!source.trim() || !isQuizableTerm(term)) return null;

  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`\\b${escaped}\\b`, "i");
  const match = source.match(regex);
  if (!match) return null;

  const questionText = source.replace(regex, "___");
  return { questionText, correctAnswer: match[0] };
}

/** Fisher-Yates shuffle */
export function shuffleArray<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function passesDistractorHeuristics(
  term: string,
  correctLower: string,
): boolean {
  if (!isQuizableTerm(term)) return false;
  return term.toLowerCase() !== correctLower;
}

function extractCandidatePos(meaningJson: unknown): string | null {
  if (!meaningJson || typeof meaningJson !== "object") return null;
  const gc = (meaningJson as Record<string, unknown>).grammarContract;
  if (!gc || typeof gc !== "object") return null;

  // v2 path: metadata.pos
  const meta = (gc as Record<string, unknown>).metadata;
  if (meta && typeof meta === "object") {
    const pos = (meta as Record<string, unknown>).pos;
    if (typeof pos === "string" && pos.trim()) return pos.trim().toLowerCase();
  }

  // legacy fallback
  const legacy = (gc as Record<string, unknown>).universalPos;
  if (typeof legacy === "string" && legacy.trim()) return legacy.trim().toLowerCase();

  return null;
}

/**
 * Picks up to n distractors from translate_word_analyses.
 * Strategy (tiered, language-agnostic):
 *   1. Pull a wide random pool (200 terms) for the same lang pair.
 *   2. Hard reject: multi-word, digit-bearing, len < 3, function-word POS (ADP/DET/PRON/…).
 *   3. Score + filter by tier:
 *        A. POS matches the correct word (preferred — same grammatical slot)
 *        B. POS unknown for candidate (fallback when A is sparse)
 *        C. POS differs (last-resort fallback)
 *      +3 bonus if candidate appears in the word's collocations (semantic neighbor).
 *   4. Random jitter tie-breaker → variety across calls.
 */
export async function pickDistractors(
  supabase: SupabaseClient,
  opts: {
    correctAnswer: string;
    collocations: string[];
    pos: string | null;
    sourceLang: string;
    targetLang: string;
    n: number;
  },
): Promise<string[]> {
  const { correctAnswer, collocations, pos, sourceLang, targetLang, n } = opts;
  const correctLower = correctAnswer.toLowerCase();
  const posLower = pos ? pos.toLowerCase() : null;

  const collocationWords = new Set<string>();
  for (const c of collocations) {
    for (const raw of c.toLowerCase().split(/\s+/)) {
      const clean = raw.replace(/[^\p{L}'-]/gu, "");
      if (clean.length >= MIN_TERM_LEN && clean !== correctLower) {
        collocationWords.add(clean);
      }
    }
  }

  const { data: analyses } = await supabase
    .from("translate_word_analyses")
    .select("term, meaning_json")
    .eq("version", 0)
    .eq("source_lang", sourceLang)
    .eq("target_lang", targetLang)
    .neq("term", correctAnswer)
    .limit(200);

  const tierA: { term: string; score: number; jitter: number }[] = []; // POS match
  const tierB: { term: string; score: number; jitter: number }[] = []; // POS unknown
  const tierC: { term: string; score: number; jitter: number }[] = []; // POS mismatch
  const seen = new Set<string>([correctLower]);

  for (const row of analyses ?? []) {
    // Sadece yeni şema (v2) kayıtlarını distractor olarak kullan — kalite güvencesi.
    const mjRaw = row.meaning_json as { grammarSchemaVersion?: number } | null;
    if (mjRaw?.grammarSchemaVersion !== 2) continue;

    const term = String(row.term ?? "").trim();
    if (!passesDistractorHeuristics(term, correctLower)) continue;
    const lterm = term.toLowerCase();
    if (seen.has(lterm)) continue;
    seen.add(lterm);

    const candidatePos = extractCandidatePos(row.meaning_json);
    // Hard reject: fonksiyon kelimelerini (ADP/DET/PRON/PART/…) distractor yapma.
    if (candidatePos && !isContentWordPos(candidatePos)) continue;

    const bonus = collocationWords.has(lterm) ? 3 : 0;
    const entry = { term, score: bonus, jitter: Math.random() };

    if (posLower && candidatePos) {
      if (candidatePos === posLower) tierA.push(entry);
      else tierC.push(entry);
    } else if (posLower && !candidatePos) {
      tierB.push(entry);
    } else {
      tierA.push(entry);
    }
  }

  const bySort = (
    a: { score: number; jitter: number },
    b: { score: number; jitter: number },
  ) => b.score - a.score || b.jitter - a.jitter;

  tierA.sort(bySort);
  tierB.sort(bySort);
  tierC.sort(bySort);

  const picked: string[] = [];
  // Sıra: A (POS eşleşme) → C (POS farklı) → B son çare (POS bilinmiyor)
  for (const t of [tierA, tierC]) {
    for (const item of t) {
      if (picked.length >= n) break;
      picked.push(item.term);
    }
    if (picked.length >= n) break;
  }
  // Tier B — yalnızca hâlâ eksik distractor varsa son çare olarak kullan.
  if (picked.length < n) {
    for (const item of tierB) {
      if (picked.length >= n) break;
      picked.push(item.term);
    }
  }

  return picked.slice(0, n);
}

/**
 * Upserts a quiz question for (word_analysis_id, example_index).
 * Uses service-role Supabase client since authenticated users cannot insert.
 * Returns the question id, or null on failure.
 */
export async function upsertQuizQuestion(
  adminSupabase: SupabaseClient,
  opts: {
    wordAnalysisId: string;
    questionText: string;
    correctAnswer: string;
    distractors: string[];
    pos: string | null;
    register: string | null;
    sourceLang: string;
    targetLang: string;
    exampleIndex: number;
  },
): Promise<string | null> {
  const { data: existing } = await adminSupabase
    .from("translate_quiz_questions")
    .select("id")
    .eq("word_analysis_id", opts.wordAnalysisId)
    .eq("example_index", opts.exampleIndex)
    .maybeSingle();

  if (existing?.id) return String(existing.id);

  const { data: inserted, error } = await adminSupabase
    .from("translate_quiz_questions")
    .insert({
      word_analysis_id: opts.wordAnalysisId,
      question_text: opts.questionText,
      correct_answer: opts.correctAnswer.toLowerCase(),
      distractors: opts.distractors,
      pos: opts.pos ?? null,
      register: opts.register ?? null,
      source_lang: opts.sourceLang,
      target_lang: opts.targetLang,
      example_index: opts.exampleIndex,
    })
    .select("id")
    .maybeSingle();

  if (error || !inserted) return null;
  return String(inserted.id);
}

/** Extracts POS from a LearnerAnalysisJson.
 *  v2: grammarContract.metadata.pos  (UniversalWordContract)
 *  legacy fallback: grammarContract.universalPos
 */
export function extractPos(meaningJson: LearnerAnalysisJson): string | null {
  const gc = meaningJson.grammarContract;
  if (!gc || typeof gc !== "object") return null;

  // v2 path: metadata.pos
  const meta = (gc as Record<string, unknown>).metadata;
  if (meta && typeof meta === "object") {
    const pos = (meta as Record<string, unknown>).pos;
    if (typeof pos === "string" && pos.trim()) return pos.trim().toLowerCase();
  }

  // legacy fallback
  const legacy = (gc as Record<string, unknown>).universalPos;
  if (typeof legacy === "string" && legacy.trim()) return legacy.trim().toLowerCase();

  return null;
}

/** Extracts register from a LearnerAnalysisJson (grammarContract.register). */
export function extractRegister(
  meaningJson: LearnerAnalysisJson,
): string | null {
  const gc = meaningJson.grammarContract;
  if (gc && typeof gc === "object" && "register" in gc) {
    const val = String((gc as Record<string, unknown>).register ?? "").trim();
    return val || null;
  }
  return null;
}
