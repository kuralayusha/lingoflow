import type { ThinkingConfig } from "@google/genai";
import { ThinkingLevel } from "@google/genai";

const FLASH_LITE = "gemini-2.5-flash-lite";
const PRO_25 = "gemini-2.5-pro";

/** 2.5 Pro uses `thinkingBudget` instead of `thinkingLevel` (`thinkingLevel` returns 400). */

/** Thinking off (0) for `gemini-2.5-flash-lite`, dynamic budget (-1) for `gemini-2.5-pro`, low level for others. */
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
