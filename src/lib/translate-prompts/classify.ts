import type { Schema } from "@google/genai";
import { Type } from "@google/genai";

import { appendJsonShapeBlock, CLASSIFY_JSON_SHAPE } from "./prompt-output-shapes";
import { udTypesConstraintText } from "./ud-codes";
import type { ClassifyResult, TranslateContentType } from "./types";

const CONTENT_TYPE_ENUM: Schema = {
  type: Type.STRING,
  format: "enum",
  enum: ["paragraph", "sentence", "word", "phrase"],
  description: "paragraph = multi-sentence block; sentence = one clause; phrase = idiom/fixed expression; word = single token",
};

export function buildClassifyResponseSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      isValid: {
        type: Type.BOOLEAN,
        description:
          "true for any real word/phrase in a natural language (including a single dictionary token, inflected form, proper name, acronym, or technical term). false only for empty/whitespace-only, pure punctuation/symbols, keyboard gibberish, or repeated nonsense with no readable lexical item",
      },
      source_lang: {
        type: Type.STRING,
        description:
          "ISO 639-1 lowercase: language the selection is actually written in (script/vocabulary), not the learner's most-used language unless truly ambiguous; do not label Latin-only English rants as nb/nl/sv/da without clear markers of those languages",
      },
      content_type: CONTENT_TYPE_ENUM,
      isPrivate: {
        type: Type.BOOLEAN,
        description:
          "true only for highly sensitive non-translation risks: live credentials, payment/bank data, government IDs, full street address + identifiable person, credible violent threat. Ordinary profanity, insults, or angry rants are NOT private — set false so learners can study them.",
      },
    },
    required: ["isValid", "source_lang", "content_type", "isPrivate"],
  } satisfies Schema;
}

export type ClassifyPromptInput = {
  /**
   * Seçili metin. `buildClassifyPrompt` (tek round-trip classifier) tam bir
   * prompt üretmek için bu alanı kullanır. Yeni birleşik akışta (systemInstruction
   * yaklaşımı) seçili metin kullanıcı turunda ayrıca gönderildiğinden bu alan
   * opsiyonel olarak boş bırakılabilir.
   */
  selectedText?: string;
  targetLangCode: string;
  /** Azalan öncelik sırası (yüzde ile); boşsa talimat yok */
  sourceLangRanking: { lang: string; percent: number }[];
  /** Profilde sabit kaynak dil; null/undefined = otomatik (ek blok yok) */
  preferredSourceLang?: string | null;
};

const SOURCE_LANG_RULES_WHEN_UNLOCKED = [
  "source_lang rules (critical):",
  "- Decide source_lang from the ACTUAL orthography and wording of the selection, not from the learner's habits.",
  "- Vietnamese (vi) uses Latin letters with distinctive diacritics (ă â đ ê ô ơ ư and tone marks). Plain ASCII words like \"catch\" or \"hello\" are not Vietnamese unless the whole selection is unmistakably Vietnamese in context.",
  "- If the selection is unambiguously in one language, output that code even if it is not first in the learner priority list.",
  "- English vs Scandinavian/Dutch (nb, nn, no, sv, da, nl): do NOT output nb/nn/no/sv/da/nl unless the vocabulary and grammar clearly match that language (e.g. Norwegian \"jeg\", \"og\", \"ikke\", \"på\"; Dutch \"het\", \"niet\", \"jij\").",
  "- Global English colloquial, profanity, or UI strings using English contractions (it's, don't), pronoun I, articles the/a, and common verbs like forgot/remember/keys are **en** — not Norwegian Bokmål.",
  "- Examples that MUST be source_lang \"en\": \"Oh, fuck! I forgot my keys.\", \"It's slow as hell\", \"What the hell happened?\"",
  "",
].join("\n");

/** Sınıflandırma görevleri + UD hatırlatıcısı — önbelleğe uygun sabit blok. */
export function buildClassifyPromptStaticTasksSection(): string {
  return [
    "Tasks:",
    "1) isValid: Can a learner study this selection as language content?",
    "   - Set TRUE for: normal words (even one token), short fragments, idioms, full sentences, paragraphs, numbers mixed with words, hashtags/handles if they contain a clear lexical word, and any text that a translator could render in another language.",
    "   - Examples that MUST be TRUE: \"texts\", \"hello\", \"a\", \"OK\", \"DNA\", \"résumé\", \"こんにちは\" (with script), \"2024 budget\".",
    "   - Set FALSE only for: blank/whitespace; lone punctuation with no letters; random keysmash (\"asdfgh\"); unreadable noise; strings that are clearly not language (e.g. only \"###\" or \"...\" with no words).",
    "   - Do NOT reject short or common English (or other) words as \"not meaningful enough\" — if it is a real lexical item, it is valid.",
    "2) source_lang: ISO 639-1 two-letter code for the language the selection is written in.",
    `3) content_type: "paragraph" if multiple sentences or clearly a block of prose (even without perfect punctuation).`,
    '"sentence" if roughly one sentence or main clause.',
    '"phrase" if fixed expression / idiom / short non-sentential chunk.',
    '"word" if a single lexical item (possibly hyphenated compound).',
    "4) isPrivate: true only for highly sensitive risks (live credentials, payment/bank data, government IDs, full street address + identifiable person, credible violent threat). Ordinary profanity or insults in a rant → false.",
    "",
    "UD reminder (for your own reasoning only): allowed coarse POS tags if needed later: " +
      udTypesConstraintText(),
  ].join("\n");
}

export type ClassifyPromptDynamicOptions = {
  /** Birleşik promptta `Learner TARGET (UI)` zaten verildiğinde tekrar etme. */
  omitLearnerTargetExplanationLine?: boolean;
};

function buildRankingBlockText(input: ClassifyPromptInput): string {
  if (input.sourceLangRanking.length === 0) return "";
  return [
    "The learner often translates FROM these languages (ordered by PRIORITY — first = most frequent):",
    JSON.stringify(input.sourceLangRanking),
    "Use this list ONLY as a tie-breaker when the same surface form could plausibly belong to two or more languages (e.g. identical spelling in different languages).",
    "Never pick a language from this list when the selection's script, spelling, and vocabulary clearly point to a different language.",
    "",
  ].join("\n");
}

function buildRankingBlockTextTemplate(input: ClassifyPromptInput): string {
  if (input.sourceLangRanking.length === 0) return "";
  return [
    "The learner often translates FROM these languages (ordered by PRIORITY — first = most frequent):",
    "{sourceLangRanking}",
    "Use this list ONLY as a tie-breaker when the same surface form could plausibly belong to two or more languages (e.g. identical spelling in different languages).",
    "Never pick a language from this list when the selection's script, spelling, and vocabulary clearly point to a different language.",
    "",
  ].join("\n");
}

function buildPreferredBlockText(pref: string): string {
  if (pref.length < 2) return "";
  return [
    "=== FIXED DEFAULT SOURCE LANGUAGE (MANDATORY) ===",
    `The learner chose DEFAULT INPUT LANGUAGE in settings: ISO 639-1 "${pref}".`,
    "Unless the selection uses a writing system that cannot be that language (Greek, Cyrillic, Arabic, Hebrew, CJK, Thai, Devanagari, etc.), you MUST set source_lang to exactly this two-letter code.",
    "Homographs and identical spellings across Latin languages (e.g. \"burro\" Spanish donkey vs Italian butter, Portuguese/French/Spanish overlaps) MUST use the user's preferred code — never pick a different Latin language because it is statistically more common.",
    "Do not override this with \"most likely\" or \"default\" Spanish/English guesses.",
    "",
  ].join("\n");
}

function buildPreferredBlockTextTemplate(pref: string): string {
  if (pref.length < 2) return "";
  return [
    "=== FIXED DEFAULT SOURCE LANGUAGE (MANDATORY) ===",
    'The learner chose DEFAULT INPUT LANGUAGE in settings: ISO 639-1 "{preferredSourceLang}".',
    "Unless the selection uses a writing system that cannot be that language (Greek, Cyrillic, Arabic, Hebrew, CJK, Thai, Devanagari, etc.), you MUST set source_lang to exactly this two-letter code.",
    "Homographs and identical spellings across Latin languages (e.g. \"burro\" Spanish donkey vs Italian butter, Portuguese/French/Spanish overlaps) MUST use the user's preferred code — never pick a different Latin language because it is statistically more common.",
    "Do not override this with \"most likely\" or \"default\" Spanish/English guesses.",
    "",
  ].join("\n");
}

function buildSourceLangRulesLocked(pref: string): string {
  return [
    "source_lang rules (critical) — fixed default source language is ON:",
    `- You MUST output source_lang = "${pref}" for this selection if the text is compatible with that language (Latin script text, including words shared with other Latin languages).`,
    "- Only use a different ISO code if the text clearly uses another script (e.g. Cyrillic, Greek, Arabic) or is unmistakably not written in the preferred language.",
    "",
  ].join("\n");
}

const SOURCE_LANG_RULES_WHEN_LOCKED_TEMPLATE = [
  "source_lang rules (critical) — fixed default source language is ON:",
  '- You MUST output source_lang = "{preferredSourceLang}" for this selection if the text is compatible with that language (Latin script text, including words shared with other Latin languages).',
  "- Only use a different ISO code if the text clearly uses another script (e.g. Cyrillic, Greek, Arabic) or is unmistakably not written in the preferred language.",
  "",
].join("\n");

/** Kaynak dil sırası, varsayılan kaynak dil ve hedef dil kodu — istek başına değişen bağlam. */
export function buildClassifyPromptDynamicSection(
  input: ClassifyPromptInput,
  options?: ClassifyPromptDynamicOptions,
): string {
  const pref = input.preferredSourceLang?.trim().toLowerCase().slice(0, 8) ?? "";
  const parts: string[] = [buildPreferredBlockText(pref), buildRankingBlockText(input)];
  if (!options?.omitLearnerTargetExplanationLine) {
    parts.push(`Learner target (explanation) language code: "${input.targetLangCode}".`, "");
  }
  parts.push(pref.length >= 2 ? buildSourceLangRulesLocked(pref) : SOURCE_LANG_RULES_WHEN_UNLOCKED);
  return parts.join("\n");
}

/** Log şablonu — {@link buildClassifyPromptDynamicSection} ile aynı yapı. */
export function buildClassifyPromptDynamicSectionTemplate(
  input: ClassifyPromptInput,
  options?: ClassifyPromptDynamicOptions,
): string {
  const pref = input.preferredSourceLang?.trim().toLowerCase().slice(0, 8) ?? "";
  const parts: string[] = [buildPreferredBlockTextTemplate(pref), buildRankingBlockTextTemplate(input)];
  if (!options?.omitLearnerTargetExplanationLine) {
    parts.push('Learner target (explanation) language code: "{targetLangCode}".', "");
  }
  parts.push(pref.length >= 2 ? SOURCE_LANG_RULES_WHEN_LOCKED_TEMPLATE : SOURCE_LANG_RULES_WHEN_UNLOCKED);
  return parts.join("\n");
}

/** Seçili metin veya kullanıcı turu — her zaman en sonda. */
export function buildClassifyPromptInputSection(input: ClassifyPromptInput): string {
  return typeof input.selectedText === "string" && input.selectedText.length > 0
    ? ["Selected text:", '"""', input.selectedText, '"""'].join("\n")
    : "The Selected text is delivered as the next user message. Treat the entire user turn as the Selected text for all tasks above.";
}

export function buildClassifyPromptInputSectionTemplate(input: ClassifyPromptInput): string {
  return typeof input.selectedText === "string" && input.selectedText.length > 0
    ? ["Selected text:", '"""', "{selectedText}", '"""'].join("\n")
    : "The Selected text is delivered as the next user message. Treat the entire user turn as the Selected text for all tasks above.";
}

/**
 * Şekil banner'ı (CLASSIFY_JSON_SHAPE) hariç classifys gövdesi — tek adımlı unified çeviri promptunda yeniden kullanılır.
 * Sıra: sabit görevler → dinamik bağlam → girdi.
 */
export function buildClassifyPromptBodyAfterShape(input: ClassifyPromptInput): string {
  return [
    buildClassifyPromptStaticTasksSection(),
    "",
    buildClassifyPromptDynamicSection(input),
    "",
    buildClassifyPromptInputSection(input),
  ].join("\n");
}

/**
 * Log için: istek başına doldurulan alanlar `{placeholder}` ile gösterilir (AI'ya gönderilmez).
 */
export function buildClassifyPromptBodyAfterShapeTemplate(
  input: ClassifyPromptInput,
): string {
  return [
    buildClassifyPromptStaticTasksSection(),
    "",
    buildClassifyPromptDynamicSectionTemplate(input),
    "",
    buildClassifyPromptInputSectionTemplate(input),
  ].join("\n");
}

/** Foto modu — görevler + UD (sabit blok). */
export function buildClassifyPromptPhotoStaticTasksSection(): string {
  return [
    "Tasks (apply to the text you extract from the image):",
    "1) extractedSourceText: copy the primary translatable text region of the image VERBATIM — preserve original script, casing, diacritics, punctuation, and line breaks. Prefer the largest / most central / most prominent text block. If the image contains multiple unrelated text regions, choose the single most prominent one. If no readable text exists, set extractedSourceText to \"\" and isValid=false.",
    "2) isValid: TRUE if extractedSourceText is a learnable lexical item / phrase / sentence / paragraph; FALSE for empty, whitespace-only, lone punctuation, random keysmash, or unreadable noise.",
    "3) source_lang: ISO 639-1 two-letter code for the language extractedSourceText is written in.",
    `4) content_type: "paragraph" if multiple sentences or clearly a block of prose; "sentence" if roughly one sentence/main clause; "phrase" if fixed expression / idiom / short non-sentential chunk; "word" if a single lexical item.`,
    "5) isPrivate: true only for highly sensitive risks (live credentials, payment/bank data, government IDs, full street address + identifiable person, credible violent threat). Ordinary profanity or insults → false.",
    "",
    "After extracting the text, treat extractedSourceText as if it were the Selected text and produce the nested analysis branch matching content_type using the same rules as the text prompt.",
    "",
    "UD reminder (for your own reasoning only): allowed coarse POS tags if needed later: " +
      udTypesConstraintText(),
  ].join("\n");
}

function buildPhotoRankingBlockText(input: Omit<ClassifyPromptInput, "selectedText">): string {
  if (input.sourceLangRanking.length === 0) return "";
  return [
    "The learner often translates FROM these languages (ordered by PRIORITY — first = most frequent):",
    JSON.stringify(input.sourceLangRanking),
    "Use this list ONLY as a tie-breaker when the same surface form could plausibly belong to two or more languages (e.g. identical spelling in different languages).",
    "Never pick a language from this list when the extracted text's script, spelling, and vocabulary clearly point to a different language.",
    "",
  ].join("\n");
}

function buildPhotoRankingBlockTextTemplate(input: Omit<ClassifyPromptInput, "selectedText">): string {
  if (input.sourceLangRanking.length === 0) return "";
  return [
    "The learner often translates FROM these languages (ordered by PRIORITY — first = most frequent):",
    "{sourceLangRanking}",
    "Use this list ONLY as a tie-breaker when the same surface form could plausibly belong to two or more languages (e.g. identical spelling in different languages).",
    "Never pick a language from this list when the extracted text's script, spelling, and vocabulary clearly point to a different language.",
    "",
  ].join("\n");
}

function buildPhotoPreferredBlockText(pref: string): string {
  if (pref.length < 2) return "";
  return [
    "=== FIXED DEFAULT SOURCE LANGUAGE (MANDATORY) ===",
    `The learner chose DEFAULT INPUT LANGUAGE in settings: ISO 639-1 "${pref}".`,
    "Unless the extracted text uses a writing system that cannot be that language (Greek, Cyrillic, Arabic, Hebrew, CJK, Thai, Devanagari, etc.), you MUST set source_lang to exactly this two-letter code.",
    "Homographs and identical spellings across Latin languages MUST use the user's preferred code — never pick a different Latin language because it is statistically more common.",
    "",
  ].join("\n");
}

function buildPhotoPreferredBlockTextTemplate(pref: string): string {
  if (pref.length < 2) return "";
  return [
    "=== FIXED DEFAULT SOURCE LANGUAGE (MANDATORY) ===",
    'The learner chose DEFAULT INPUT LANGUAGE in settings: ISO 639-1 "{preferredSourceLang}".',
    "Unless the extracted text uses a writing system that cannot be that language (Greek, Cyrillic, Arabic, Hebrew, CJK, Thai, Devanagari, etc.), you MUST set source_lang to exactly this two-letter code.",
    "Homographs and identical spellings across Latin languages MUST use the user's preferred code — never pick a different Latin language because it is statistically more common.",
    "",
  ].join("\n");
}

export function buildClassifyPromptPhotoDynamicSection(
  input: Omit<ClassifyPromptInput, "selectedText">,
  options?: ClassifyPromptDynamicOptions,
): string {
  const pref = input.preferredSourceLang?.trim().toLowerCase().slice(0, 8) ?? "";
  const parts: string[] = [buildPhotoPreferredBlockText(pref), buildPhotoRankingBlockText(input)];
  if (!options?.omitLearnerTargetExplanationLine) {
    parts.push(`Learner target (explanation) language code: "${input.targetLangCode}".`, "");
  }
  return parts.join("\n");
}

export function buildClassifyPromptPhotoDynamicSectionTemplate(
  input: Omit<ClassifyPromptInput, "selectedText">,
  options?: ClassifyPromptDynamicOptions,
): string {
  const pref = input.preferredSourceLang?.trim().toLowerCase().slice(0, 8) ?? "";
  const parts: string[] = [
    buildPhotoPreferredBlockTextTemplate(pref),
    buildPhotoRankingBlockTextTemplate(input),
  ];
  if (!options?.omitLearnerTargetExplanationLine) {
    parts.push('Learner target (explanation) language code: "{targetLangCode}".', "");
  }
  return parts.join("\n");
}

/**
 * Foto modu için classify gövdesi — `Selected text` literal bloğu yerine
 * görselden okunacak `extractedSourceText` üzerinden sınıflandırma yapılır.
 */
export function buildClassifyPromptBodyForPhoto(
  input: Omit<ClassifyPromptInput, "selectedText">,
): string {
  return [
    buildClassifyPromptPhotoStaticTasksSection(),
    "",
    buildClassifyPromptPhotoDynamicSection(input),
  ].join("\n");
}

/** Log için — {@link buildClassifyPromptBodyForPhoto} ile aynı yapı, dinamik alanlar placeholder. */
export function buildClassifyPromptBodyForPhotoTemplate(
  input: Omit<ClassifyPromptInput, "selectedText">,
): string {
  return [
    buildClassifyPromptPhotoStaticTasksSection(),
    "",
    buildClassifyPromptPhotoDynamicSectionTemplate(input),
  ].join("\n");
}

export function buildClassifyPrompt(input: ClassifyPromptInput): string {
  return [
    "You are a strict JSON classifier for a language-learning assistant.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(CLASSIFY_JSON_SHAPE),
    buildClassifyPromptBodyAfterShape(input),
  ].join("\n");
}

const CONTENT_TYPES = new Set<TranslateContentType>([
  "paragraph",
  "sentence",
  "word",
  "phrase",
]);

export function normalizeClassifyPayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  return {
    isValid: Boolean(o.isValid),
    source_lang: String(o.source_lang ?? "")
      .trim()
      .toLowerCase()
      .slice(0, 8),
    content_type: String(o.content_type ?? "")
      .trim()
      .toLowerCase(),
    isPrivate: Boolean(o.isPrivate),
  };
}

export function isClassifyResult(parsed: unknown): parsed is ClassifyResult {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (typeof o.isValid !== "boolean") return false;
  if (typeof o.isPrivate !== "boolean") return false;
  if (typeof o.source_lang !== "string" || o.source_lang.length < 2) return false;
  if (typeof o.content_type !== "string") return false;
  if (!CONTENT_TYPES.has(o.content_type as TranslateContentType)) return false;
  return true;
}
