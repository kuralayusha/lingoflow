import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import { appendJsonShapeBlock, PARAGRAPH_JSON_SHAPE } from "./prompt-output-shapes";
import {
  contentCompletenessInstructionLines,
  internalConsistencyInstructionLines,
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
} from "./target-lang-instruction";
import type { ParagraphAnalysisPayload, ParagraphSentenceSlice } from "./types";

export function buildParagraphResponseSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      translation: {
        type: SchemaType.STRING,
        description:
          "Full natural translation: preserve tone and profanity AND every clause/participant — no omitted tails or wrong referent (e.g. mess vs job)",
      },
      sentences: {
        type: SchemaType.ARRAY,
        description:
          "Ordered sentence slices that reconstruct the original when concatenated with correct spacing implied by indices",
        items: {
          type: SchemaType.OBJECT,
          properties: {
            text: {
              type: SchemaType.STRING,
              description: "Exact substring from original including trailing punctuation for that sentence",
            },
            startIndex: {
              type: SchemaType.INTEGER,
              description: "Inclusive UTF-16 code unit index in original",
            },
            endIndex: {
              type: SchemaType.INTEGER,
              description: "Exclusive UTF-16 code unit index in original",
            },
          },
          required: ["text", "startIndex", "endIndex"],
        },
      },
    },
    required: ["translation", "sentences"],
  } satisfies Schema;
}

export function buildParagraphPrompt(input: {
  original: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
}): string {
  return [
    "You are an expert translator for language learners.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(PARAGRAPH_JSON_SHAPE),
    `Source language (${input.sourceLang}): ${input.sourceLangName}`,
    `Target language (${input.targetLang}): ${input.targetLangName}`,
    ...strictTargetLanguageInstructionLines(input.targetLang, input.targetLangName),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "translation: stable, natural full translation of the entire selection into the target language — same register as the source (including vulgarity); never polite-rewrite. Preserve **exclamatory interjections** (e.g. \"Oh, fuck!\") as profane exclamations in the target, not as unrelated \"fool\" insults (see shared REGISTER rules).",
    "sentences: split the ORIGINAL into consecutive sentence units.",
    "Each item: text MUST equal original.slice(startIndex, endIndex) exactly (same characters, casing, punctuation).",
    "Indices use UTF-16 code units like JavaScript string indices.",
    "Sentences must be in left-to-right order, non-overlapping, covering the full original without gaps.",
    "If indices are uncertain, keep sentence `text` substrings in strict left-to-right order so they concatenate to the full original (including single spaces between sentences).",
    "",
    "Original:",
    '"""',
    input.original,
    '"""',
  ].join("\n");
}

export function normalizeParagraphPayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  const sents = Array.isArray(o.sentences) ? o.sentences : [];
  return {
    translation: String(o.translation ?? ""),
    sentences: sents.map((item) => {
      if (typeof item !== "object" || item === null) {
        return { text: "", startIndex: 0, endIndex: 0 };
      }
      const s = item as Record<string, unknown>;
      return {
        text: String(s.text ?? ""),
        startIndex: Number(s.startIndex ?? 0),
        endIndex: Number(s.endIndex ?? 0),
      };
    }),
  };
}

export function validateParagraphAgainstOriginal(
  original: string,
  p: ParagraphAnalysisPayload,
): boolean {
  if (typeof original !== "string") return false;
  const n = original.length;
  if (!p.translation.trim()) return false;
  if (!Array.isArray(p.sentences) || p.sentences.length === 0) return false;
  let prev = 0;
  for (const s of p.sentences) {
    const { startIndex, endIndex, text } = s;
    if (
      !Number.isInteger(startIndex) ||
      !Number.isInteger(endIndex) ||
      startIndex < 0 ||
      endIndex > n ||
      startIndex >= endIndex ||
      startIndex < prev
    ) {
      return false;
    }
    if (original.slice(startIndex, endIndex) !== text) return false;
    prev = endIndex;
  }
  return prev === n;
}

function rebuildIfExactJoin(
  original: string,
  parts: string[],
): ParagraphSentenceSlice[] | null {
  const joined = parts.join("");
  if (joined !== original) return null;
  let pos = 0;
  return parts.map((text) => {
    const startIndex = pos;
    const endIndex = pos + text.length;
    pos = endIndex;
    return { text, startIndex, endIndex };
  });
}

/**
 * Model bazen `text` doğru sırayla gelirken UTF-16 indeksleri kayar veya cümle arası
 * boşlukları bir cümleye dahil etmez. Bu durumda indeksleri orijinale göre yeniden üretir.
 */
export function repairParagraphPayload(
  original: string,
  p: ParagraphAnalysisPayload,
): ParagraphAnalysisPayload | null {
  const parts = p.sentences.map((s) => s.text);
  if (parts.some((t) => t.length === 0)) return null;

  const exact = rebuildIfExactJoin(original, parts);
  if (exact) return { translation: p.translation, sentences: exact };

  const joined = parts.join("");
  if (original.startsWith(joined)) {
    const tail = original.slice(joined.length);
    if (tail.length > 0 && tail.trim() === "") {
      const parts2 = parts.slice();
      parts2[parts2.length - 1] = parts2[parts2.length - 1]! + tail;
      const withTail = rebuildIfExactJoin(original, parts2);
      if (withTail) return { translation: p.translation, sentences: withTail };
    }
  }

  const flexible = rebuildAllowingWhitespaceGaps(original, parts);
  if (flexible) return { translation: p.translation, sentences: flexible };

  return null;
}

function rebuildAllowingWhitespaceGaps(
  original: string,
  parts: string[],
): ParagraphSentenceSlice[] | null {
  const n = original.length;
  let nextSearch = 0;
  const out: ParagraphSentenceSlice[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    const idx = original.indexOf(part, nextSearch);
    if (idx === -1) return null;
    const gap = original.slice(nextSearch, idx);
    if (gap.trim() !== "") return null;

    if (i === 0) {
      const text = gap + part;
      const startIndex = 0;
      const endIndex = idx + part.length;
      if (original.slice(startIndex, endIndex) !== text) return null;
      out.push({ text, startIndex, endIndex });
      nextSearch = endIndex;
      continue;
    }

    if (gap.length > 0) {
      const last = out[out.length - 1]!;
      const mergedText = last.text + gap;
      const newEnd = last.endIndex + gap.length;
      if (original.slice(last.startIndex, newEnd) !== mergedText) return null;
      out[out.length - 1] = {
        text: mergedText,
        startIndex: last.startIndex,
        endIndex: newEnd,
      };
    }

    const startIndex = idx;
    const endIndex = idx + part.length;
    if (original.slice(startIndex, endIndex) !== part) return null;
    out.push({ text: part, startIndex, endIndex });
    nextSearch = endIndex;
  }

  if (nextSearch < n) {
    const tail = original.slice(nextSearch);
    if (tail.trim() !== "") return null;
    const last = out[out.length - 1]!;
    const mergedText = last.text + tail;
    const newEnd = last.endIndex + tail.length;
    if (original.slice(last.startIndex, newEnd) !== mergedText) return null;
    out[out.length - 1] = {
      text: mergedText,
      startIndex: last.startIndex,
      endIndex: newEnd,
    };
    nextSearch = n;
  }

  return nextSearch === n ? out : null;
}

export function isParagraphAnalysisPayload(
  parsed: unknown,
): parsed is ParagraphAnalysisPayload {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (typeof o.translation !== "string") return false;
  if (!Array.isArray(o.sentences)) return false;
  for (const s of o.sentences) {
    if (typeof s !== "object" || s === null) return false;
    const x = s as Record<string, unknown>;
    if (typeof x.text !== "string") return false;
    if (typeof x.startIndex !== "number" || !Number.isFinite(x.startIndex)) return false;
    if (typeof x.endIndex !== "number" || !Number.isFinite(x.endIndex)) return false;
  }
  return true;
}
