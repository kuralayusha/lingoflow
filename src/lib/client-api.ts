import { ensureOkEnvelope, fetchJson } from "@/lib/http-client";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import {
  isTranslateHttpSuccess,
  translateApiResponseToLearner,
} from "@/lib/translate-workspace-bridge";
import type { LibraryEntryListItem } from "@/lib/library-api";

export type SettingsPayload = {
  ok: true;
  authenticated: boolean;
  targetLanguage: string;
  /** null = automatic source language detection */
  sourceLanguage?: string | null;
  /** Automatic library tracking on word translation */
  autoAddToLibrary?: boolean;
  email?: string;
  name?: string;
  timezone?: string;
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

type PatchBatchResponse = {
  ok: true;
  data: { updated: number } | { deleted: number };
};

export type TranslatePayload = {
  data: LearnerAnalysisJson;
  fromCache: boolean;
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
  return ensureOkEnvelope<SettingsPayload>(payload, "Could not load settings.");
}

export async function patchSettings(input: {
  preferred_language?: string;
  name?: string;
  timezone?: string;
  /** null = auto detect */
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
  ensureOkEnvelope<{ ok: true }>(payload, "Could not update settings.");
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
    "Could not load dashboard data.",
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
    "Could not load the library list.",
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
    "Could not update library rows.",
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
  ensureOkEnvelope<{ ok: true }>(payload, "Could not remove the library row.");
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
    "Could not load the library row.",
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
  ensureOkEnvelope<{ ok: true }>(payload, "Could not create the analysis.");
  if (!isTranslateHttpSuccess(payload)) {
    throw new Error("Could not create the analysis.");
  }
  return {
    data: translateApiResponseToLearner(input.text.trim(), payload),
    fromCache: payload.fromCache === true,
  };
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
  ensureOkEnvelope<{ ok: true }>(payload, "Sign-in failed.");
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
  const okPayload = ensureOkEnvelope<RegisterResponse>(payload, "Registration failed.");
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
  ensureOkEnvelope<{ ok: true }>(payload, "Password reset request failed.");
}

export async function logout(): Promise<void> {
  const payload = await fetchJson<unknown>(
    "/api/auth/logout",
    sessionInit({
      method: "POST",
    }),
  );
  ensureOkEnvelope<{ ok: true }>(payload, "Could not sign out.");
}
