import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import {
  buildClassifyPromptBodyAfterShape,
  buildClassifyPromptBodyForPhoto,
  buildClassifyResponseSchema,
  type ClassifyPromptInput,
} from "./classify";
import {
  appendJsonShapeBlock,
  GRAMMAR_CONTRACT_JSON_SHAPE,
  PARAGRAPH_JSON_SHAPE,
  PHRASE_JSON_SHAPE,
  SENTENCE_JSON_SHAPE,
  UNIFIED_TRANSLATE_ROOT_SHAPE,
} from "./prompt-output-shapes";
import { HARD_CONSTRAINT_LINES } from "./parts/hard-constraint";
import { BASE_INSTRUCTIONS_LINES } from "./parts/base-instructions";
import { buildTypologyRulesLines } from "./parts/typology-rules";
import { WORD_CONTRACT_PILLAR_LINES } from "./parts/word-contract-pillars";
import { buildUniversalWordBranchSchema } from "./universal-word";
import { buildParagraphResponseSchema } from "./paragraph";
import { buildPhraseResponseSchema } from "./phrase";
import { buildSentenceResponseSchema } from "./sentence";
import {
  contentCompletenessInstructionLines,
  internalConsistencyInstructionLines,
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
  wordBranchFieldLanguageInstructionLines,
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
      word: buildUniversalWordBranchSchema(),
    },
    required: cls.required ?? [
      "isValid",
      "source_lang",
      "content_type",
      "isPrivate",
    ],
  } satisfies Schema;
}

/** Foto modu — extractedSourceText zorunlu, ek olarak görselden çıkarılan metni içerir. */
export function buildUnifiedTranslatePhotoResponseSchema(): Schema {
  const cls = buildClassifyResponseSchema();
  if (cls.type !== SchemaType.OBJECT || !cls.properties) {
    throw new Error("buildClassifyResponseSchema must be an OBJECT");
  }
  return {
    type: SchemaType.OBJECT,
    properties: {
      extractedSourceText: {
        type: SchemaType.STRING,
        description:
          "The primary translatable text detected inside the supplied image, copied verbatim (preserving original script, punctuation, casing). Empty string only if no readable text exists in the image.",
      },
      ...cls.properties,
      paragraph: buildParagraphResponseSchema(),
      sentence: buildSentenceResponseSchema(),
      phrase: buildPhraseResponseSchema(),
      word: buildUniversalWordBranchSchema(),
    },
    required: [
      "extractedSourceText",
      ...(cls.required ?? [
        "isValid",
        "source_lang",
        "content_type",
        "isPrivate",
      ]),
    ],
  } satisfies Schema;
}

export type UnifiedTranslatePhotoPromptInput = Omit<
  UnifiedTranslatePromptInput,
  "selectedText"
>;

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

  const semanticsWordBlock = hasParent
    ? [
        "Word branch — semantics (critical):",
        "- `semantics.directTranslation` = short lexical equivalent in TARGET for this sense from the parent sentence.",
        "- `semantics.explanationTarget` = teaching prose (register, nuance) — NOT a second full translation.",
        "- `semantics.senseAlternativesByPos` MUST be exactly [].",
        "",
      ].join("\n")
    : [
        "Word branch — no parent sentence:",
        "- `semantics.explanationTarget` MUST be exactly \"\".",
        "",
        "MULTIPLE SENSES ENFORCEMENT — `semantics.directTranslation` + `semantics.senseAlternativesByPos` (mandatory when content_type is word):",
        "- Do **not** ship a \"one gloss only\" dictionary entry when the lemma is **homonymous**, **strongly polysemous**, or has clearly separate **domain/register** readings that learners must distinguish (e.g. medicine vs law vs commerce). Populate **distinct** senses in TARGET.",
        "- **`semantics.directTranslation`** = the single **statistically dominant / dictionary-first-line** gloss for the lemma (matches `metadata.pos` as head POS). Short (typically 1–8 words).",
        "- **`semantics.senseAlternativesByPos`** = array of `{ pos, translation }`. Each element is **one learner-visible sense line**: one row = one gloss. Repeat `pos` when several senses share the same UD POS but differ in meaning — **never** merge unrelated meanings into one vague gloss.",
        "- **Domain / field splits:** When the same surface has major readings in different spheres (medical vs legal vs everyday, etc.), you **must** reflect that: separate rows; put disambiguation **inside `translation`** using short TARGET-language hints — parentheses, domain adjectives, or gloss + qualifier — so senses are unmistakable.",
        "- **Polysemy / homonymy floor:** If **at least three** well-established distinct senses exist in ordinary lexicography / everyday use (examples: German *Abteilung*, English *bank*, *lead*), you MUST output **at least three distinct TARGET gloss strings in total** across **`directTranslation` plus all `senseAlternativesByPos[].translation`** (the dominant counts as one). If fewer than three genuine major senses exist, output only those — **never invent** rare or technical ghost senses just to pad the list.",
        "- Do **not** duplicate the exact same `translation` string in multiple rows; do **not** repeat the full `directTranslation` verbatim as the only alternate — other rows must carry **additional** senses (paraphrase/slash synonyms for the **same** sense should be **one** row, not several).",
        "- **Minimum row count guidance:** narrow technical lemmas with a single dominant reading may use an **empty** `senseAlternativesByPos` ([]). High-ambiguity lemmas must **not** stop at [] or a single alternate when more major readings exist.",
        "",
      ].join("\n");

  return [
    ...BASE_INSTRUCTIONS_LINES,
    "You are also a language-learning assistant. In ONE JSON object you MUST (1) classify the selection AND (2) when isValid is true, produce the full learner analysis in the nested branch matching content_type.",
    "English instructions here; learner-facing strings follow the global TARGET-language rules below.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE),
    "Nested shapes (embed under the matching key only):",
    appendJsonShapeBlock(PARAGRAPH_JSON_SHAPE),
    appendJsonShapeBlock(SENTENCE_JSON_SHAPE),
    appendJsonShapeBlock(PHRASE_JSON_SHAPE),
    appendJsonShapeBlock(GRAMMAR_CONTRACT_JSON_SHAPE),
    "",
    "=== Classification + selection (same tasks as below) ===",
    buildClassifyPromptBodyAfterShape(input),
    "",
    ...buildTypologyRulesLines(input),
    ...WORD_CONTRACT_PILLAR_LINES,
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
    ...wordBranchFieldLanguageInstructionLines(),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "Paragraph branch (`paragraph` key): full paragraph translation plus sentences[] slicing the ORIGINAL selection (UTF-16 indices; slices cover entire selection with no gaps). Same register as source.",
    "Sentence branch (`sentence` key): translation + breakdown.parts MUST partition the Selected text exactly (full coverage, not sparse). fixedPhrases only for non-compositional idioms — else [].",
    "Phrase branch (`phrase` key): literalTranslation + idiomaticTranslation + meta + breakdown; anti-stuttering rules apply.",
    "Word branch (`word` key): grammarSchemaVersion 2 Universal Grammar Contract — lemma.term / metadata.pos / morphology / semantics / pronunciation; synonyms/antonyms/examples.source must match source_lang.",
    parentCtx,
    semanticsWordBlock,
    "Fusional rows: morphology.inflections[].grammarNoteSource is always in the SOURCE metalanguage when present.",
    "",
    "Sentence breakdown coverage (repeat): breakdown.parts must PARTITION the Selected text string with no gaps/overlaps; typical medium sentences need many parts; vulgar intensifiers stay with what they modify.",
    "",
    "Phrase breakdown.tenseAndConjugation / prepositionsOrCases: substantive notes only — else \"\".",
    "",
    "Consistency: After you choose source_lang, every source-side field (lemma.term, synonyms, examples.source, morphology.parts/morphology.inflections[].form) must match that language's script and vocabulary.",
    ...HARD_CONSTRAINT_LINES,
  ].join("\n");
}

/**
 * Foto modu — Selected text yerine yüklenen görselden kaynak metni AI çıkarır
 * (extractedSourceText). Geri kalan kurallar `buildUnifiedTranslatePrompt` ile
 * birebir aynıdır.
 */
export function buildUnifiedTranslatePhotoPrompt(
  input: UnifiedTranslatePhotoPromptInput,
): string {
  return [
    ...BASE_INSTRUCTIONS_LINES,
    "You are also a language-learning assistant. Input: an image attached inline by the learner — a rectangular region cropped from a web page, screenshot, photo, or scanned document.",
    "In ONE JSON object you MUST (1) READ the primary translatable text from the image into the top-level field `extractedSourceText`, (2) classify it, AND (3) when isValid is true, produce the full learner analysis in the nested branch matching content_type.",
    "Extraction rules (critical):",
    "- Copy the detected text VERBATIM into `extractedSourceText` — preserve script, casing, diacritics, punctuation, intra-word line breaks (turn hard line wraps inside the same paragraph into single spaces).",
    "- Choose ONE coherent text region — the largest, most central, or most visually prominent. Ignore decorative chrome, watermarks, navigation, and unrelated UI labels around it.",
    "- If multiple separate text regions are equally prominent, prefer the topmost / leftmost.",
    "",
    "NO-TEXT / UNREADABLE POLICY (mandatory — DO NOT HALLUCINATE):",
    "- Set `extractedSourceText` to \"\" AND `isValid` to false (omit all nested branches) in ANY of these cases:",
    "  a) The image is blank, solid color, gradient, noise, or only decorative (photos, illustrations, icons, logos, emojis) with no legible written language.",
    "  b) Text in the image is too blurry / low-resolution / occluded / cut-off / pixelated to read with confidence.",
    "  c) Only symbols, punctuation, numbers without lexical context, random glyphs, or ornamental characters are visible (e.g. \"###\", \"...\", \"▬▬\", single digit in isolation).",
    "  d) Only UI chrome / navigation / watermark / timestamp / button icons are visible — no content sentence or lexical word meant to be read.",
    "- NEVER invent, guess, complete, translate from visual context, or describe the image. If you cannot READ concrete glyphs, return empty.",
    "- It is MUCH better to return empty than to hallucinate text.",
    "Then treat `extractedSourceText` AS IF it were the Selected text for the rest of the pipeline (classification + nested branch analysis) using the same rules as the text-mode prompt.",
    "English instructions here; learner-facing strings follow the global TARGET-language rules below.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE),
    "Top-level adds an additional required string field: `extractedSourceText`.",
    "Nested shapes (embed under the matching key only):",
    appendJsonShapeBlock(PARAGRAPH_JSON_SHAPE),
    appendJsonShapeBlock(SENTENCE_JSON_SHAPE),
    appendJsonShapeBlock(PHRASE_JSON_SHAPE),
    appendJsonShapeBlock(GRAMMAR_CONTRACT_JSON_SHAPE),
    "",
    "=== Classification + selection (same tasks as below) ===",
    buildClassifyPromptBodyForPhoto(input),
    "",
    ...buildTypologyRulesLines({
      ...input,
      selectedText: "",
    } as ClassifyPromptInput & { targetLangName: string }),
    ...WORD_CONTRACT_PILLAR_LINES,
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
    ...wordBranchFieldLanguageInstructionLines(),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "Paragraph branch (`paragraph` key): full paragraph translation plus sentences[] slicing the EXTRACTED text (UTF-16 indices over `extractedSourceText`; slices cover the entire string with no gaps). Same register as source.",
    "Sentence branch (`sentence` key): translation + breakdown.parts MUST partition `extractedSourceText` exactly (full coverage, not sparse). fixedPhrases only for non-compositional idioms — else [].",
    "Phrase branch (`phrase` key): literalTranslation + idiomaticTranslation + meta + breakdown; anti-stuttering rules apply.",
    "Word branch (`word` key): grammarSchemaVersion 2 Universal Grammar Contract — lemma.term / metadata.pos / morphology / semantics / pronunciation; synonyms/antonyms/examples.source must match source_lang.",
    "Word branch — no parent sentence (photo mode):",
    "- `semantics.explanationTarget` MUST be exactly \"\".",
    "- Use `semantics.senseAlternativesByPos` for alternate senses per POS — see grammar contract shape.",
    "Fusional rows: morphology.inflections[].grammarNoteSource is always in the SOURCE metalanguage when present.",
    "",
    "Sentence breakdown coverage (repeat): breakdown.parts must PARTITION the extractedSourceText string with no gaps/overlaps; typical medium sentences need many parts; vulgar intensifiers stay with what they modify.",
    "",
    "Phrase breakdown.tenseAndConjugation / prepositionsOrCases: substantive notes only — else \"\".",
    "",
    "Consistency: After you choose source_lang, every source-side field (lemma.term, synonyms, examples.source, morphology.parts/morphology.inflections[].form) must match that language's script and vocabulary.",
    ...HARD_CONSTRAINT_LINES,
  ].join("\n");
}

/** Foto modu — sınıflandırma sonrası nested payload'tan extractedSourceText'i ayıklar. */
export function extractExtractedSourceText(parsed: unknown): string {
  if (typeof parsed !== "object" || parsed === null) return "";
  const o = parsed as Record<string, unknown>;
  const v = o.extractedSourceText;
  return typeof v === "string" ? v : "";
}
