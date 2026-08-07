/**
 * Feature flag for the chef → parallel skills translate path.
 * Enable with `TRANSLATE_MULTI_AGENT=1` or `true` (case-insensitive).
 * Default: off (unified single-call path).
 */
export function isTranslateMultiAgentEnabled(): boolean {
  const v = process.env.TRANSLATE_MULTI_AGENT?.trim() ?? "";
  return v === "1" || v.toLowerCase() === "true";
}
