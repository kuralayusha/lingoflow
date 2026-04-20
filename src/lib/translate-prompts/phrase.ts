import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import { ALLOWED_UD_TYPES } from "./ud-codes";
import { appendJsonShapeBlock, PHRASE_JSON_SHAPE } from "./prompt-output-shapes";
import {
  contentCompletenessInstructionLines,
  internalConsistencyInstructionLines,
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
} from "./target-lang-instruction";
import type { PhraseAnalysisPayload } from "./types";

/**
 * Model bazen "çekimlenmez" / "not conjugated" gibi dolgu döndürür; kart gizlensin diye boş kabul edilir.
 */
export function normalizeTenseConjugationDisplay(raw: string): string {
  const t = raw.normalize("NFKC").trim();
  if (!t) return "";
  if (t.length > 200) return t;
  const low = t.toLowerCase();
  const looksLikeNoConjugationNote =
    /çekimlenmez|çekim\s*yok|fiil\s*çekimi\s*yok|cannot\s+be\s+conjugat|not\s+conjugat|no\s+conjugation|does\s+not\s+conjugate|inflection\s+n\/?a|çekimlendir(il)?emez/i.test(
      low,
    );
  if (looksLikeNoConjugationNote && t.length <= 160) return "";
  return t;
}

/** Noktalama hariç kelime özü — tekrar tespiti için */
function wordCoreForDedupe(w: string): string {
  return w.replace(/^[\p{P}\p{Z}]+|[\p{P}\p{Z}]+$/gu, "").toLowerCase();
}

function collapseConsecutiveDuplicateWords(seg: string): string {
  const words = seg.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    const core = wordCoreForDedupe(w);
    if (!core) {
      out.push(w);
      continue;
    }
    const prevCore =
      out.length > 0 ? wordCoreForDedupe(out[out.length - 1]) : "";
    if (core === prevCore) continue;
    out.push(w);
  }
  return out.join(" ");
}

/**
 * "sanki, sanki sanki" gibi anlamsız tekrarları sadeleştirir (virgülle ayrılmış aynı öbekler dahil).
 */
export function normalizePhraseTranslationField(s: string): string {
  let t = s.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!t) return t;
  const segments = t.split(",").map((x) => x.trim()).filter(Boolean);
  if (segments.length === 0) return "";
  const pieces: string[] = [];
  for (const seg of segments) {
    const collapsed = collapseConsecutiveDuplicateWords(seg);
    const trimmed = collapsed.trim();
    if (!trimmed) continue;
    const last = pieces[pieces.length - 1];
    if (
      last !== undefined &&
      wordCoreForDedupe(last) === wordCoreForDedupe(trimmed)
    ) {
      continue;
    }
    pieces.push(trimmed);
  }
  return pieces.join(", ");
}

const udEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const phrasePartSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    udType: udEnum,
    originalSpan: { type: SchemaType.STRING },
    segmentTranslations: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.STRING,
        description:
          "Rendering in TARGET for this span — match source rudeness/profanity (no polite softening)",
      },
    },
    gloss: {
      type: SchemaType.STRING,
      description:
        "Brief grammatical/register note in TARGET only — must not substitute mild meaning for a harsh span",
    },
    isEmphasis: { type: SchemaType.BOOLEAN },
  },
  required: [
    "udType",
    "originalSpan",
    "segmentTranslations",
    "gloss",
    "isEmphasis",
  ],
};

export function buildPhraseResponseSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      literalTranslation: {
        type: SchemaType.STRING,
        description:
          "Single coherent literal gloss in TARGET language; preserve coarse register if source is coarse; no stuttering or repeating the same word (e.g. not \"sanki, sanki sanki\")",
      },
      idiomaticTranslation: {
        type: SchemaType.STRING,
        description:
          "ONE natural equivalent in TARGET only; match vulgarity/tone of source — no polite sanitizing; no redundant lexical repetition or duplicate commas",
      },
      meta: {
        type: SchemaType.OBJECT,
        properties: {
          register: {
            type: SchemaType.STRING,
            description: `ONLY in learner target language (not English unless target is "en")`,
          },
          emotionalTone: {
            type: SchemaType.STRING,
            description: `ONLY in learner target language (not English unless target is "en")`,
          },
          usageContext: {
            type: SchemaType.STRING,
            description: `ONLY in learner target language (not English unless target is "en")`,
          },
        },
        required: ["register", "emotionalTone", "usageContext"],
      },
      breakdown: {
        type: SchemaType.OBJECT,
        properties: {
          parts: { type: SchemaType.ARRAY, items: phrasePartSchema },
          tenseAndConjugation: {
            type: SchemaType.STRING,
            description:
              "Tense/verb inflection notes in target language, or empty \"\" if nothing substantive (e.g. invariable phrase). Never filler like \"cannot be conjugated\"",
          },
          prepositionsOrCases: {
            type: SchemaType.STRING,
            description:
              "Prep/case notes — ONLY in learner target language (not English unless target is en)",
          },
        },
        required: ["parts", "tenseAndConjugation", "prepositionsOrCases"],
      },
      falseFriendsWarning: {
        type: SchemaType.STRING,
        description: "In TARGET language only or empty",
      },
    },
    required: [
      "literalTranslation",
      "idiomaticTranslation",
      "meta",
      "breakdown",
      "falseFriendsWarning",
    ],
  } satisfies Schema;
}

export function buildPhrasePrompt(input: {
  phrase: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
}): string {
  return [
    "You explain fixed expressions and idioms for language learners.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(PHRASE_JSON_SHAPE),
    `Source (${input.sourceLang} / ${input.sourceLangName}), target (${input.targetLang} / ${input.targetLangName}).`,
    ...strictTargetLanguageInstructionLines(input.targetLang, input.targetLangName),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "literalTranslation: one coherent string in the target language (may be deliberately clumsy for pedagogy). Do NOT repeat the same word or near-duplicate glosses (no stuttering like \"X, X X\" or \"sanki, sanki sanki\"). No meaningless comma chains.",
    "idiomaticTranslation: ONE best natural equivalent in the target language — concise, idiomatic, human; **same rudeness/profanity level as the source** (no bowdlerizing). If the phrase embeds a whole clause, do not drop participants or purpose (CONTENT COVERAGE). Same anti-repetition rule: never output the same lemma twice in a row or comma-separated duplicates. If unsure, prefer a single short phrase that is still complete in sense.",
    "meta.* and breakdown prose must be ONLY in the target language — never English unless target is en.",
    "breakdown.parts use ONLY allowed udType enum values; originalSpan copied exactly from the phrase (source language).",
    "Each part's segmentTranslations must obey register fidelity **and** correct sense (vulgar intensifier in source → vulgar intensifier in target, not an unrelated personal slur with different semantics).",
    "",
    "breakdown.tenseAndConjugation: ONLY if there is a real pattern to teach (tense, agreement, auxiliaries, separable verb, etc.). If the expression is invariable, has no verb inflection to explain, or would only get a useless note like \"not conjugated\", return exactly \"\" (empty string). Never output filler sentences stating that conjugation does not apply — empty is correct.",
    "breakdown.prepositionsOrCases: same rule — substantive notes only, else \"\".",
    "",
    "Phrase:",
    '"""',
    input.phrase,
    '"""',
  ].join("\n");
}

export function normalizePhrasePayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  const metaIn = o.meta;
  const meta =
    typeof metaIn === "object" && metaIn !== null
      ? (metaIn as Record<string, unknown>)
      : {};
  const bdIn = o.breakdown;
  const bd =
    typeof bdIn === "object" && bdIn !== null
      ? (bdIn as Record<string, unknown>)
      : {};
  const parts = Array.isArray(bd.parts) ? bd.parts : [];
  return {
    literalTranslation: normalizePhraseTranslationField(
      String(o.literalTranslation ?? ""),
    ),
    idiomaticTranslation: normalizePhraseTranslationField(
      String(o.idiomaticTranslation ?? ""),
    ),
    meta: {
      register: String(meta.register ?? ""),
      emotionalTone: String(meta.emotionalTone ?? ""),
      usageContext: String(meta.usageContext ?? ""),
    },
    breakdown: {
      parts: parts.map((item) => {
        if (typeof item !== "object" || item === null) {
          return {
            udType: "X",
            originalSpan: "",
            segmentTranslations: [] as string[],
            gloss: "",
            isEmphasis: false,
          };
        }
        const p = item as Record<string, unknown>;
        const st = Array.isArray(p.segmentTranslations)
          ? p.segmentTranslations.filter((x): x is string => typeof x === "string")
          : [];
        return {
          udType: String(p.udType ?? "X").toUpperCase(),
          originalSpan: String(p.originalSpan ?? ""),
          segmentTranslations: st,
          gloss: String(p.gloss ?? ""),
          isEmphasis: Boolean(p.isEmphasis),
        };
      }),
      tenseAndConjugation: normalizeTenseConjugationDisplay(
        String(bd.tenseAndConjugation ?? ""),
      ),
      prepositionsOrCases: String(bd.prepositionsOrCases ?? ""),
    },
    falseFriendsWarning:
      o.falseFriendsWarning === null || o.falseFriendsWarning === undefined
        ? ""
        : String(o.falseFriendsWarning),
  };
}

export function isPhraseAnalysisPayload(
  parsed: unknown,
): parsed is PhraseAnalysisPayload {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (typeof o.literalTranslation !== "string") return false;
  if (typeof o.idiomaticTranslation !== "string") return false;
  const m = o.meta;
  if (typeof m !== "object" || m === null) return false;
  const b = o.breakdown;
  if (typeof b !== "object" || b === null) return false;
  return true;
}
