import { learnerJsonToUniversalWordContract } from "../lib/dictionary-bridge";
import type { LearnerAnalysisJson as StoredLearnerAnalysis } from "../lib/learner-analysis";

/** /api/translate başarı gövdesi (LearnerAnalysisJson dışı yeni sözleşme) */
export type TranslateSuccessEnvelope = {
  ok: true;
  kind: "paragraph" | "sentence" | "phrase" | "word";
  recordId?: string;
  /** translate_word_analyses v0 id — kütüphane yer imi */
  wordAnalysisId?: string;
  /** translate_user_tracked_words id — takipte dolu yer imi */
  libraryTrackedEntryId?: string | null;
  /** Uzantı: POST tamamlanmadan yer imi görünümü (sunucudan gelmez) */
  libraryTrackedOptimistic?: boolean;
  sourceLang: string;
  targetLang: string;
  isPrivate: boolean;
  data: unknown;
  fromCache?: boolean;
  legacyWordCache?: boolean;
  /** Foto modu (/api/translate-photo): görselden çıkarılan kaynak metin */
  extractedText?: string;
};

export type LearnerAnalysisJson = {
  inputType: "word" | "sentence" | "multiple";
  original: string;
  targetLanguage: string;
  sourceLanguage: string;
  sourceLanguageName: string;
  targetLanguageName: string;
  analysis: {
    meaning: string;
    grammar: string;
    synonyms: string[];
    collocations: string[];
    antonyms: string[];
    breakdown: {
      parts: {
        label: string;
        span: string;
        segmentTranslation: string;
        gloss: string;
      }[];
    };
    variation: string;
  };
  translation: string;
  sourcePronunciation: string;
  examples: { source: string; target: string; isFigurative?: boolean }[];
};

export function isTranslateSuccessEnvelope(
  j: unknown,
): j is TranslateSuccessEnvelope {
  if (typeof j !== "object" || j === null) return false;
  const o = j as Record<string, unknown>;
  if (o.ok !== true) return false;
  const k = o.kind;
  if (k !== "paragraph" && k !== "sentence" && k !== "phrase" && k !== "word") {
    return false;
  }
  if (typeof o.sourceLang !== "string" || typeof o.targetLang !== "string") {
    return false;
  }
  return typeof o.data === "object" && o.data !== null;
}

export function isLearnerAnalysisJson(j: unknown): j is LearnerAnalysisJson {
  if (typeof j !== "object" || j === null) return false;
  const o = j as Record<string, unknown>;
  const it = o.inputType;
  if (it !== "word" && it !== "sentence" && it !== "multiple") return false;
  return typeof o.original === "string";
}

export function langBadgeLabel(sourceCode: string, targetCode: string): string {
  const s = sourceCode.trim().toLowerCase().slice(0, 8);
  const t = targetCode.trim().toLowerCase().slice(0, 8);
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "language" });
    return `${dn.of(s) ?? s} → ${dn.of(t) ?? t}`;
  } catch {
    return `${s} → ${t}`;
  }
}

/**
 * Çeviri yüklenirken: hedef dil ayarlardan; kaynak ayarlarda sabit dil veya dil algılama.
 * Parantez / kind gösterilmez (sınıflandırma sonrası `metaBadgeFromClassifiedProgress` ile gelir).
 */
export function metaBadgeLoadingPlaceholder(
  settingsSource: string | null | undefined,
  targetLang: string,
): string {
  const t = targetLang.trim().toLowerCase().slice(0, 8);
  const tgt = t.length >= 2 ? t : "en";
  const raw =
    typeof settingsSource === "string" ? settingsSource.trim().toLowerCase().slice(0, 8) : "";
  const isAutoDetect =
    raw.length < 2 ||
    raw === "root" ||
    raw === "auto" ||
    raw === "und" ||
    raw === "mul";
  const sourceLabel = isAutoDetect
    ? "Dil Algıla"
    : (() => {
        try {
          const dn = new Intl.DisplayNames(["en"], { type: "language" });
          return dn.of(raw.slice(0, 8)) ?? raw;
        } catch {
          return raw;
        }
      })();
  let targetLabel: string;
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "language" });
    targetLabel = dn.of(tgt) ?? tgt;
  } catch {
    targetLabel = tgt;
  }
  return `${sourceLabel} → ${targetLabel}`;
}

/** Uzantı rozeti — geliştirici için içerik türü parantez içinde (kind / API ile uyumlu). */
export function metaBadgeFromEnvelope(e: TranslateSuccessEnvelope): string {
  return `${langBadgeLabel(e.sourceLang, e.targetLang)} (${e.kind})`;
}

/** Sınıflandırma tamamlandı; tam çeviri gövdesi henüz yok (uzantı NDJSON ara satırı). */
export function metaBadgeFromClassifiedProgress(
  sourceLang: string,
  targetLang: string,
  kind: TranslateSuccessEnvelope["kind"],
): string {
  return `${langBadgeLabel(sourceLang, targetLang)} (${kind})`;
}

export function metaBadgeFromLearner(r: LearnerAnalysisJson): string {
  const sl = r.sourceLanguage.trim().toLowerCase().slice(0, 8);
  const tl = r.targetLanguage.trim().toLowerCase().slice(0, 8);
  return `${langBadgeLabel(sl.length >= 2 ? sl : "en", tl.length >= 2 ? tl : "en")} (${r.inputType})`;
}

/**
 * Geçmiş / kütüphane önbelleğindeki kelime analizi → ana panel ile aynı HTML için envelope.
 * Yalnızca inputType === "word" (kütüphane satırları böyle); aksi halde null.
 */
export function libraryLearnerToSuccessEnvelope(
  r: LearnerAnalysisJson,
): TranslateSuccessEnvelope | null {
  if (r.inputType !== "word") return null;
  const stored = r as unknown as StoredLearnerAnalysis;
  const data = learnerJsonToUniversalWordContract(stored);
  const sl = r.sourceLanguage.trim().toLowerCase().slice(0, 8);
  const tl = r.targetLanguage.trim().toLowerCase().slice(0, 8);
  const gv = (stored as { grammarSchemaVersion?: number }).grammarSchemaVersion;
  return {
    ok: true,
    kind: "word",
    sourceLang: sl.length >= 2 ? sl : "en",
    targetLang: tl.length >= 2 ? tl : "en",
    isPrivate: false,
    data,
    fromCache: true,
    legacyWordCache: gv !== 2,
  };
}

export type TranslateUiState =
  | { status: "idle" }
  | { status: "logged_out" }
  | {
      status: "loading";
      sourceText: string;
      parentSentence?: string;
    }
  | { status: "done"; source: "library"; result: LearnerAnalysisJson; fromCache?: boolean }
  | {
      status: "done";
      source: "translate";
      envelope: TranslateSuccessEnvelope;
      selectionText: string;
      parentSentence?: string;
      fromCache?: boolean;
    }
  | { status: "error"; message: string };

export function metaBadgeFromDoneUi(prev: TranslateUiState): string | undefined {
  if (prev.status !== "done") return undefined;
  if (prev.source === "library") return metaBadgeFromLearner(prev.result);
  return metaBadgeFromEnvelope(prev.envelope);
}

/**
 * chrome.storage.local'dan gelen eski / kısmi nesneleri güvenli TranslateUiState'e çevirir.
 * Eski sürüm: { status: "done", result } — `source` yoktu.
 */
export function normalizeTranslateUiFromStorage(
  raw: unknown,
): TranslateUiState | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw !== "object") return undefined;
  const s = raw as Record<string, unknown>;
  const status = s.status;
  if (status === "idle") return { status: "idle" };
  if (status === "logged_out") return { status: "logged_out" };
  if (status === "error" && typeof s.message === "string") {
    return { status: "error", message: s.message };
  }
  if (status === "loading" && typeof s.sourceText === "string") {
    return {
      status: "loading",
      sourceText: s.sourceText,
      ...(typeof s.parentSentence === "string" && s.parentSentence.trim().length > 0
        ? { parentSentence: s.parentSentence.trim() }
        : {}),
    };
  }
  if (status !== "done") return undefined;

  if (s.source === "library" && isLearnerAnalysisJson(s.result)) {
    return {
      status: "done",
      source: "library",
      result: s.result,
      fromCache: s.fromCache === true,
    };
  }

  if (
    s.source === "translate" &&
    isTranslateSuccessEnvelope(s.envelope) &&
    typeof s.selectionText === "string"
  ) {
    return {
      status: "done",
      source: "translate",
      envelope: s.envelope,
      selectionText: s.selectionText,
      ...(typeof s.parentSentence === "string" && s.parentSentence.trim().length > 0
        ? { parentSentence: s.parentSentence.trim() }
        : {}),
      fromCache: s.fromCache === true,
    };
  }

  if (s.source === undefined && isLearnerAnalysisJson(s.result)) {
    return {
      status: "done",
      source: "library",
      result: s.result,
      fromCache: s.fromCache === true,
    };
  }

  return { status: "idle" };
}
