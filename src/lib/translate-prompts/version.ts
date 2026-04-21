/**
 * Statik prompt sürümü — Gemini context cache anahtarının bir parçası olarak
 * kullanılır. Statik instruction'da (BASE_INSTRUCTIONS_LINES, typology kuralları,
 * word contract, JSON shape'leri, target-lang yönergesi vs.) anlamlı bir değişiklik
 * yapıldığında bu sürümü artırın; eski cache otomatik olarak by-pass edilip yenisi
 * oluşturulur.
 *
 * Format: tarih-revizyon (YYYY-MM-DD-N).
 */
export const TRANSLATE_PROMPT_VERSION = "2026-04-22-1";
