import {
  isLearnerAnalysisJson,
  normalizeLearnerAnalysisPayload,
  type LearnerAnalysisJson,
} from "@/lib/learner-analysis";

const LIMIT_MAX = 50;
const DEFAULT_LIMIT = 50;

export type LibraryListSort = "newest" | "oldest";
export type LibraryListStatus = "all" | "learning" | "mastered";

export type LibraryEntryListItem = {
  id: string;
  wordAnalysisId: string;
  term: string;
  gloss: string;
  masteryScore: number;
  lastReviewedAt: string | null;
  status: "learning" | "mastered";
  createdAt: string;
  sourceLang: string;
};

export function glossFromMeaningJson(meaningJson: unknown): string {
  if (typeof meaningJson !== "object" || meaningJson === null) return "";
  const t = (meaningJson as Record<string, unknown>).translation;
  return typeof t === "string" ? t.trim() : "";
}

export function parseLibraryListLimit(raw: string | null): number {
  const n = raw ? Number.parseInt(raw, 10) : DEFAULT_LIMIT;
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, LIMIT_MAX);
}

export function encodeLibraryOffsetCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url");
}

export function decodeLibraryOffsetCursor(raw: string | null): number {
  if (!raw?.trim()) return 0;
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8");
    const o = JSON.parse(json) as { o?: unknown };
    const n = typeof o.o === "number" ? o.o : Number(o.o);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.floor(n);
  } catch {
    return 0;
  }
}

export function meaningJsonToLearnerAnalysis(
  raw: unknown,
): LearnerAnalysisJson | null {
  const normalized = normalizeLearnerAnalysisPayload(raw);
  return isLearnerAnalysisJson(normalized) ? normalized : null;
}

export { LIMIT_MAX, DEFAULT_LIMIT };
