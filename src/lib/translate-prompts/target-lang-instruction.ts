/**
 * Gemini sistem/prompt dili İngilizce olsa da öğrenci çıktısı hedef dilde olmalı.
 * Bu blok tüm çeviri/sözlük/deyim promptlarına eklenir.
 */
export function strictTargetLanguageInstructionLines(
  targetLang: string,
  targetLangName: string,
): string[] {
  const tl = targetLang.trim().toLowerCase().slice(0, 8);
  const name = targetLangName.trim() || tl;
  return [
    "",
    `CRITICAL — learner output language: ${name} (ISO 639-1: ${tl}).`,
    `Every explanation, gloss, translation line, warning, meta note, and inflection gloss meant for the learner MUST be written ONLY in ${name}.`,
    tl === "en"
      ? "Use English for all learner-facing strings (target is English)."
      : `Do NOT use English for learner explanations or glosses — use ONLY ${name}. Do not mix languages in a single field.`,
    "Where the schema requires source-language lemmas, example sentences, synonyms, or antonyms, keep those in the SOURCE language only; all other learner text stays in the target language above.",
  ];
}
