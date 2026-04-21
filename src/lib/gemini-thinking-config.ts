import type { ThinkingConfig } from "@google/genai";
import { ThinkingLevel } from "@google/genai";

const FLASH_LITE = "gemini-2.5-flash-lite";

/** `gemini-2.5-flash-lite` için thinking kapatılır; diğer modellerde düşük thinking seviyesi kullanılır. */
export function thinkingConfigForGeminiModel(modelName: string): ThinkingConfig {
  const id = modelName.replace(/^models\//, "").trim().toLowerCase();
  if (id === FLASH_LITE) {
    return { thinkingBudget: 0 };
  }
  return { thinkingLevel: ThinkingLevel.LOW };
}
