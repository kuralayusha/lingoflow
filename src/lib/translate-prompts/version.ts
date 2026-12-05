/**
 * Static prompt version — part of the Gemini context cache key.
 * Bump it after a meaningful change to the static instruction (BASE_INSTRUCTIONS_LINES,
 * typology rules, word contract, JSON shapes, target language directive etc.);
 * the old cache is then bypassed and a new one
 * is created.
 *
 * Format: tarih-revizyon (YYYY-MM-DD-N).
 */
export const TRANSLATE_PROMPT_VERSION = "2026-04-22-1";
