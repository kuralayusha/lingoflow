/** Uzantı geçmiş listesi: önizleme + satır türü */

export type TranslateHistoryKind = "paragraph" | "sentence" | "phrase" | "word";

export type TranslateHistoryListItem = {
  kind: TranslateHistoryKind;
  id: string;
  term: string;
  gloss: string;
  sourceLang: string;
  targetLang: string;
  createdAt: string;
};

const GLOSS_MAX = 120;

export function truncatePreview(s: string, max: number): string {
  const t = s.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function glossPreviewFromAiPayload(
  kind: TranslateHistoryKind,
  raw: unknown,
): string {
  if (typeof raw !== "object" || raw === null) return "";
  const o = raw as Record<string, unknown>;
  if (kind === "paragraph" || kind === "sentence") {
    const tr = o.translation;
    return typeof tr === "string" ? truncatePreview(tr, GLOSS_MAX) : "";
  }
  if (kind === "phrase") {
    const idio = o.idiomaticTranslation;
    if (typeof idio === "string" && idio.trim()) {
      return truncatePreview(idio, GLOSS_MAX);
    }
    const lit = o.literalTranslation;
    return typeof lit === "string" ? truncatePreview(lit, GLOSS_MAX) : "";
  }
  const d = o.directTranslation;
  return typeof d === "string" ? truncatePreview(d, GLOSS_MAX) : "";
}
