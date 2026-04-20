import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import {
  buildClassifyPromptBodyAfterShape,
  buildClassifyResponseSchema,
  type ClassifyPromptInput,
} from "./classify";
import { buildDictionaryWordResponseSchema } from "./dictionary-word";
import {
  appendJsonShapeBlock,
  DICTIONARY_JSON_SHAPE,
  PARAGRAPH_JSON_SHAPE,
  PHRASE_JSON_SHAPE,
  SENTENCE_JSON_SHAPE,
  UNIFIED_TRANSLATE_ROOT_SHAPE,
} from "./prompt-output-shapes";
import { buildParagraphResponseSchema } from "./paragraph";
import { buildPhraseResponseSchema } from "./phrase";
import { buildSentenceResponseSchema } from "./sentence";
import {
  contentCompletenessInstructionLines,
  internalConsistencyInstructionLines,
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
} from "./target-lang-instruction";
import type { TranslateContentType } from "./types";

export type UnifiedTranslatePromptInput = ClassifyPromptInput & {
  targetLangName: string;
  parentSentence?: string | null;
};

export function buildUnifiedTranslateResponseSchema(): Schema {
  const cls = buildClassifyResponseSchema();
  if (cls.type !== SchemaType.OBJECT || !cls.properties) {
    throw new Error("buildClassifyResponseSchema must be an OBJECT");
  }
  return {
    type: SchemaType.OBJECT,
    properties: {
      ...cls.properties,
      paragraph: buildParagraphResponseSchema(),
      sentence: buildSentenceResponseSchema(),
      phrase: buildPhraseResponseSchema(),
      word: buildDictionaryWordResponseSchema(),
    },
    required: cls.required ?? [
      "isValid",
      "source_lang",
      "content_type",
      "isPrivate",
    ],
  } satisfies Schema;
}

export function extractAnalysisNested(
  parsed: unknown,
  contentType: TranslateContentType,
): unknown {
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const o = parsed as Record<string, unknown>;
  switch (contentType) {
    case "paragraph":
      return o.paragraph;
    case "sentence":
      return o.sentence;
    case "phrase":
      return o.phrase;
    case "word":
      return o.word;
    default:
      return undefined;
  }
}

export function buildUnifiedTranslatePrompt(
  input: UnifiedTranslatePromptInput,
): string {
  const parentTrim = input.parentSentence?.trim() ?? "";
  const hasParent = parentTrim.length > 0;
  const parentCtx = hasParent
    ? [
        "Parent sentence (for word branch disambiguation only — e.g. bank river vs bank money):",
        '"""',
        parentTrim,
        '"""',
        "",
      ].join("\n")
    : "";

  const directVsMeaningBlock = hasParent
    ? [
        "Word branch — directTranslation vs meaningExplanationTarget (critical):",
        "- `directTranslation` = short lexical equivalent in TARGET for this headword in the sense supported by the parent sentence.",
        "- `meaningExplanationTarget` = teaching prose (register, nuance) — NOT a second full translation.",
        "- `senseAlternativesByPos` MUST be exactly [].",
        "",
      ].join("\n")
    : [
        "Word branch — no parent sentence:",
        "- `meaningExplanationTarget` MUST be exactly \"\".",
        "- Use `senseAlternativesByPos` for alternate senses per POS — see dictionary shape.",
        "",
      ].join("\n");

  return [
    "You are a language-learning assistant. In ONE JSON object you MUST (1) classify the selection AND (2) when isValid is true, produce the full learner analysis in the nested branch matching content_type.",
    "English instructions here; learner-facing strings follow the global TARGET-language rules below.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE),
    "Nested shapes (embed under the matching key only):",
    appendJsonShapeBlock(PARAGRAPH_JSON_SHAPE),
    appendJsonShapeBlock(SENTENCE_JSON_SHAPE),
    appendJsonShapeBlock(PHRASE_JSON_SHAPE),
    appendJsonShapeBlock(DICTIONARY_JSON_SHAPE),
    "",
    "=== Classification + selection (same tasks as below) ===",
    buildClassifyPromptBodyAfterShape(input),
    "",
    "=== Combined analysis rules ===",
    "When isValid is TRUE:",
    "- Include exactly ONE of: `paragraph`, `sentence`, `phrase`, `word` — the key MUST equal content_type.",
    "- Omit the other three branch keys entirely (no empty objects, no null).",
    "- Apply shared TARGET-language and register rules once — below.",
    "When isValid is FALSE:",
    "- Omit `paragraph`, `sentence`, `phrase`, and `word` entirely.",
    "",
    `Learner TARGET (UI) language: ISO ${input.targetLangCode} (${input.targetLangName}).`,
    ...strictTargetLanguageInstructionLines(
      input.targetLangCode,
      input.targetLangName,
    ),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "Paragraph branch (`paragraph` key): full paragraph translation plus sentences[] slicing the ORIGINAL selection (UTF-16 indices; slices cover entire selection with no gaps). Same register as source.",
    "Sentence branch (`sentence` key): translation + breakdown.parts MUST partition the Selected text exactly (full coverage, not sparse). fixedPhrases only for non-compositional idioms — else [].",
    "Phrase branch (`phrase` key): literalTranslation + idiomaticTranslation + meta + breakdown; anti-stuttering rules apply.",
    "Word branch (`word` key): full dictionary row; lemma/synonyms/examples.source must match the true SOURCE language you inferred (source_lang).",
    parentCtx,
    directVsMeaningBlock,
    "Dictionary-only exception: inflections[].grammarNoteSource is always in the SOURCE metalanguage.",
    "",
    "Sentence breakdown coverage (repeat): breakdown.parts must PARTITION the Selected text string with no gaps/overlaps; typical medium sentences need many parts; vulgar intensifiers stay with what they modify.",
    "",
    "Phrase breakdown.tenseAndConjugation / prepositionsOrCases: substantive notes only — else \"\".",
    "",
    "Consistency: After you choose source_lang, every source-side field (lemma, synonyms, examples.source, inflections.form) must match that language's script and vocabulary.",
  ].join("\n");
}
