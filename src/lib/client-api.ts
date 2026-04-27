import type {
  CommunityFeaturedLeader,
  CommunityTrendingWord,
  CommunityWordOfDay,
} from "@/lib/community-types";
import { ensureOkEnvelope, fetchJson } from "@/lib/http-client";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import {
  isTranslateHttpSuccess,
  translateApiResponseToLearner,
} from "@/lib/translate-workspace-bridge";
import type { LibraryEntryListItem } from "@/lib/library-api";
import type {
  FlashcardAnswer,
  FlashcardCardPayload,
  PoolSource,
  TrainingSessionSummaryItem,
} from "@/lib/training-flashcard";
import type { QuizQuestion, QuizSessionSummaryItem } from "@/lib/training-quiz";

export type SettingsPayload = {
  ok: true;
  authenticated: boolean;
  targetLanguage: string;
  /** null = otomatik kaynak dil algılama */
  sourceLanguage?: string | null;
  /** Kelime çevirisinde kütüphane takibi otomatik */
  autoAddToLibrary?: boolean;
  email?: string;
  name?: string;
  timezone?: string;
  rankPoint?: number;
};

type DashboardPayload = {
  ok: true;
  data: {
    welcomeName: string;
    calendarToday: string;
    metrics: {
      volume: number;
      masteredWords: number;
      averageMastery: number;
      streakDays: number;
      rankPoint: number;
    };
    weeklyActivity: { isoDate: string; value: number }[];
    recent: {
      id: string;
      type: "added" | "reviewed" | "mastered";
      term: string;
      occurredAt: string;
    }[];
  };
};

export type CommunityPayload = {
  featured: CommunityFeaturedLeader[];
  trending: CommunityTrendingWord[];
  wordOfDay: CommunityWordOfDay | null;
};

type CommunityResponse = {
  ok: true;
  data: CommunityPayload;
};

export type LibraryEntriesPayload = {
  items: LibraryEntryListItem[];
  totalCount: number;
  hasMore: boolean;
  nextCursor: string | null;
  availableSourceLangs: { code: string; label: string }[];
};

type LibraryEntriesResponse = {
  ok: true;
  data: LibraryEntriesPayload;
};

export type LibraryEntryDetailPayload = {
  analysis: LearnerAnalysisJson;
  tracked: {
    id: string;
    wordAnalysisId: string;
    masteryScore: number;
    lastReviewedAt: string | null;
    status: "learning" | "mastered";
    createdAt: string;
    sourceLang: string;
  };
};

type LibraryEntryDetailResponse = {
  ok: true;
  data: LibraryEntryDetailPayload;
};

export type WordAnalysisDetailPayload = {
  wordAnalysisId: string;
  term: string;
  analysis: LearnerAnalysisJson;
  grammarSchemaVersion: 1 | 2;
  needsGrammarUpgrade: boolean;
  canTrack: boolean;
  isTracking: boolean;
  trackedEntryId: string | null;
  trackStatus: "learning" | "mastered" | null;
};

type WordAnalysisDetailResponse = {
  ok: true;
  data: WordAnalysisDetailPayload;
};

type TrackWordResponse = {
  ok: true;
  data: {
    trackedEntryId: string | null;
    trackStatus: "learning" | "mastered";
  };
};

type PatchBatchResponse = {
  ok: true;
  data: { updated: number } | { deleted: number };
};

export type TranslatePayload = {
  data: LearnerAnalysisJson;
  fromCache: boolean;
};

export type FlashcardPoolPayload = {
  poolSource: PoolSource;
  cardSourceLang: string;
  targetLang: string;
  cards: FlashcardCardPayload[];
  warning?: string;
};

type FlashcardPoolResponse = {
  ok: true;
  data: FlashcardPoolPayload;
};

export type FlashcardAnswerPayload = {
  word_analysis_id: string;
  was_tracked: boolean;
  answer: FlashcardAnswer;
  mastery_before: number | null;
  mastery_after: number;
  status: "learning" | "mastered";
};

type FlashcardAnswerResponse = {
  ok: true;
  data: FlashcardAnswerPayload;
};

type FlashcardCompleteResponse = {
  ok: true;
  data: {
    rankDelta: number;
  };
};

type RegisterResponse = {
  ok: true;
  session?: boolean;
  message?: string;
};

function sessionInit(init?: RequestInit): RequestInit {
  return {
    credentials: "include",
    ...init,
  };
}

export async function getSettings(): Promise<SettingsPayload> {
  const payload = await fetchJson<unknown>("/api/settings", sessionInit());
  return ensureOkEnvelope<SettingsPayload>(payload, "Ayarlar yüklenemedi.");
}

export async function patchSettings(input: {
  preferred_language?: string;
  name?: string;
  timezone?: string;
  /** null = otomatik algıla */
  sourceLanguage?: string | null;
  autoAddToLibrary?: boolean;
}): Promise<void> {
  const { sourceLanguage, autoAddToLibrary, ...rest } = input;
  const body: Record<string, unknown> = { ...rest };
  if ("sourceLanguage" in input) {
    body.source_language = sourceLanguage ?? null;
  }
  if ("autoAddToLibrary" in input) {
    body.auto_add_to_library = autoAddToLibrary;
  }
  const payload = await fetchJson<unknown>(
    "/api/settings",
    sessionInit({
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Ayarlar güncellenemedi.");
}

export async function getDashboard(): Promise<DashboardPayload["data"]> {
  const tz =
    typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "";
  const payload = await fetchJson<unknown>(
    "/api/dashboard",
    sessionInit({
      headers: tz ? { "X-User-Timezone": tz } : undefined,
    }),
  );
  const okPayload = ensureOkEnvelope<DashboardPayload>(
    payload,
    "Dashboard verileri yüklenemedi.",
  );
  return okPayload.data;
}

export async function getCommunity(): Promise<CommunityPayload> {
  const payload = await fetchJson<unknown>("/api/community", sessionInit());
  const okPayload = ensureOkEnvelope<CommunityResponse>(
    payload,
    "Topluluk verileri yüklenemedi.",
  );
  return okPayload.data;
}

export async function trackCommunityWord(
  wordAnalysisId: string,
): Promise<TrackWordResponse["data"]> {
  const payload = await fetchJson<unknown>(
    "/api/community",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wordAnalysisId }),
    }),
  );
  const okPayload = ensureOkEnvelope<TrackWordResponse>(
    payload,
    "Kelime takibe eklenemedi.",
  );
  return okPayload.data;
}

export async function getLibraryEntries(params: {
  sourceLang: string;
  status: "all" | "learning" | "mastered";
  sort: "newest" | "oldest";
  limit?: number;
  cursor?: string | null;
}): Promise<LibraryEntriesPayload> {
  const search = new URLSearchParams();
  search.set("sourceLang", params.sourceLang);
  search.set("status", params.status);
  search.set("sort", params.sort);
  search.set("limit", String(params.limit ?? 50));
  if (params.cursor) {
    search.set("cursor", params.cursor);
  }
  const payload = await fetchJson<unknown>(
    `/api/library/entries?${search.toString()}`,
    sessionInit(),
  );
  const okPayload = ensureOkEnvelope<LibraryEntriesResponse>(
    payload,
    "Kütüphane listesi yüklenemedi.",
  );
  return okPayload.data;
}

export async function patchLibraryEntriesBatch(input: {
  ids: string[];
  action: "mastered" | "learning" | "untrack";
}): Promise<number> {
  const payload = await fetchJson<unknown>(
    "/api/library/entries/batch",
    sessionInit({
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<PatchBatchResponse>(
    payload,
    "Kütüphane satırları güncellenemedi.",
  );
  if ("deleted" in okPayload.data) {
    return okPayload.data.deleted;
  }
  return okPayload.data.updated;
}

export async function deleteLibraryEntry(trackedEntryId: string): Promise<void> {
  const payload = await fetchJson<unknown>(
    `/api/library/entries/${encodeURIComponent(trackedEntryId)}`,
    sessionInit({ method: "DELETE" }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Kütüphane satırı kaldırılamadı.");
}

export async function getLibraryEntryDetail(
  trackedEntryId: string,
): Promise<LibraryEntryDetailPayload> {
  const payload = await fetchJson<unknown>(
    `/api/library/entries/${encodeURIComponent(trackedEntryId)}`,
    sessionInit(),
  );
  const okPayload = ensureOkEnvelope<LibraryEntryDetailResponse>(
    payload,
    "Kütüphane satırı yüklenemedi.",
  );
  return okPayload.data;
}

export async function getWordAnalysisDetail(
  wordAnalysisId: string,
): Promise<WordAnalysisDetailPayload> {
  const payload = await fetchJson<unknown>(
    `/api/word-analyses/${encodeURIComponent(wordAnalysisId)}`,
    sessionInit(),
  );
  const okPayload = ensureOkEnvelope<WordAnalysisDetailResponse>(
    payload,
    "Kelime analizi yüklenemedi.",
  );
  return okPayload.data;
}

export async function translateText(input: {
  text: string;
  targetLanguage: string;
  refresh: boolean;
}): Promise<TranslatePayload> {
  const payload = await fetchJson<unknown>(
    "/api/translate",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Analiz oluşturulamadı.");
  if (!isTranslateHttpSuccess(payload)) {
    throw new Error("Analiz oluşturulamadı.");
  }
  return {
    data: translateApiResponseToLearner(input.text.trim(), payload),
    fromCache: payload.fromCache === true,
  };
}

export async function getFlashcardPool(input: {
  poolSource: PoolSource;
  cardSourceLang: string;
}): Promise<FlashcardPoolPayload> {
  const payload = await fetchJson<unknown>(
    "/api/training/flashcard/pool",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<FlashcardPoolResponse>(
    payload,
    "Kart havuzu yüklenemedi.",
  );
  return okPayload.data;
}

export async function postFlashcardAnswer(input: {
  wordAnalysisId: string;
  answer: FlashcardAnswer;
  poolSource: PoolSource;
  cardSourceLang: string;
}): Promise<FlashcardAnswerPayload> {
  const payload = await fetchJson<unknown>(
    "/api/training/flashcard/answer",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<FlashcardAnswerResponse>(
    payload,
    "Kart cevabı kaydedilemedi.",
  );
  return okPayload.data;
}

export async function postFlashcardComplete(input: {
  poolSource: PoolSource;
  cardSourceLang: string;
  summary: TrainingSessionSummaryItem[];
}): Promise<void> {
  const payload = await fetchJson<unknown>(
    "/api/training/flashcard/complete",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  ensureOkEnvelope<FlashcardCompleteResponse>(
    payload,
    "Oturum tamamlanamadı.",
  );
}

export type QuizPoolPayload = {
  poolSource: PoolSource;
  cardSourceLang: string;
  targetLang: string;
  sessionId: string;
  questions: QuizQuestion[];
  warning?: string;
};

type QuizPoolResponse = {
  ok: true;
  data: QuizPoolPayload;
};

export type QuizAnswerPayload = {
  question_id: string;
  word_analysis_id: string;
  was_tracked: boolean;
  is_correct: boolean;
  correct_answer: string;
  selected_answer: string;
  mastery_before: number | null;
  mastery_after: number;
  status: "learning" | "mastered";
};

type QuizAnswerResponse = {
  ok: true;
  data: QuizAnswerPayload;
};

type QuizCompleteResponse = {
  ok: true;
  data: { rankDelta: number; wordsAdded: number };
};

export async function getQuizPool(input: {
  poolSource: PoolSource;
  cardSourceLang: string;
}): Promise<QuizPoolPayload> {
  const payload = await fetchJson<unknown>(
    "/api/training/quiz/pool",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<QuizPoolResponse>(
    payload,
    "Quiz havuzu yüklenemedi.",
  );
  return okPayload.data;
}

export async function postQuizAnswer(input: {
  questionId: string;
  selectedAnswer: string;
  responseTimeMs: number;
  sessionId: string;
  poolSource: PoolSource;
  cardSourceLang: string;
}): Promise<QuizAnswerPayload> {
  const payload = await fetchJson<unknown>(
    "/api/training/quiz/answer",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<QuizAnswerResponse>(
    payload,
    "Quiz cevabı kaydedilemedi.",
  );
  return okPayload.data;
}

export async function postQuizComplete(input: {
  poolSource: PoolSource;
  cardSourceLang: string;
  sessionId: string;
  summary: QuizSessionSummaryItem[];
  wordsToAdd?: string[];
}): Promise<{ rankDelta: number; wordsAdded: number }> {
  const payload = await fetchJson<unknown>(
    "/api/training/quiz/complete",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<QuizCompleteResponse>(
    payload,
    "Oturum tamamlanamadı.",
  );
  return okPayload.data;
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
}): Promise<void> {
  const payload = await fetchJson<unknown>(
    "/api/auth/login",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Giriş başarısız.");
}

export async function registerWithPassword(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ session: boolean; message?: string }> {
  const payload = await fetchJson<unknown>(
    "/api/auth/register",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  const okPayload = ensureOkEnvelope<RegisterResponse>(payload, "Kayıt başarısız.");
  return {
    session: okPayload.session === true,
    message: okPayload.message,
  };
}

export async function sendForgotPasswordEmail(input: {
  email: string;
}): Promise<void> {
  const payload = await fetchJson<unknown>(
    "/api/auth/forgot-password",
    sessionInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Şifre sıfırlama isteği başarısız.");
}

export async function logout(): Promise<void> {
  const payload = await fetchJson<unknown>(
    "/api/auth/logout",
    sessionInit({
      method: "POST",
    }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Çıkış yapılamadı.");
}
