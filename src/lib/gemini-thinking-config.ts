import type { ThinkingConfig } from "@google/genai";
import { ThinkingLevel } from "@google/genai";

const FLASH_LITE = "gemini-2.5-flash-lite";
const PRO_25 = "gemini-2.5-pro";

/** 2.5 Pro için `thinkingLevel` yerine `thinkingBudget` kullanılır (`thinkingLevel` 400 döner). */

/** `gemini-2.5-flash-lite` için thinking kapalı (0); `gemini-2.5-pro` için dinamik bütçe (-1); diğer modellerde düşük thinking seviyesi. */
export function thinkingConfigForGeminiModel(
  modelName: string,
): ThinkingConfig {
  const id = modelName
    .replace(/^models\//, "")
    .trim()
    .toLowerCase();
  if (id === FLASH_LITE) {
    return { thinkingBudget: 0 };
  }
  if (id === PRO_25 || id.startsWith(`${PRO_25}-`)) {
    return { thinkingBudget: -1 };
  }
  return { thinkingLevel: ThinkingLevel.LOW };
}
