import type { Schema } from "@google/genai";
import { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  extractUsageFromGeminiResult,
  type GeminiUsageSnapshot,
} from "@/lib/ai-token-consumption";
import {
  logAiGeminiGenerateContentError,
  logAiGeminiGenerateContentResult,
  logAiPromptFull,
  logAiResponseJsonParseFailure,
} from "@/lib/api-access-log";
import {
  getOrCreateContextCache,
  invalidateContextCache,
  isContextCacheInvalidError,
} from "@/lib/gemini-context-cache";
import { thinkingConfigForGeminiModel } from "@/lib/gemini-thinking-config";

export type MultiAgentImagePart = {
  mimeType: string;
  base64: string;
};

type ContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export type MultiAgentGenerateInput = {
  admin: SupabaseClient | null;
  ai: GoogleGenAI;
  modelName: string;
  /** Context-cache mode, e.g. ma_chef / ma_translate / ma_photo_chef */
  cacheMode: string;
  promptVersion: string;
  targetLangCode: string;
  targetLangName: string;
  staticInstruction: string;
  dynamicPreamble: string;
  /**
   * Selected / extracted text for skill calls.
   * Photo chef may omit this and send only `image`.
   */
  userText?: string;
  /** When set, appended as inlineData (photo chef). */
  image?: MultiAgentImagePart;
  responseSchema: Schema;
};

function imagePart(image: MultiAgentImagePart): ContentPart {
  return {
    inlineData: {
      mimeType: image.mimeType,
      data: image.base64,
    },
  };
}

/** Cached call: dynamic preamble + image? + text? */
function buildCachedUserParts(input: MultiAgentGenerateInput): ContentPart[] {
  const parts: ContentPart[] = [{ text: input.dynamicPreamble }];
  if (input.image) parts.push(imagePart(input.image));
  const text =
    typeof input.userText === "string" ? input.userText.trim() : "";
  if (text.length > 0) parts.push({ text });
  return parts;
}

/**
 * Inline call: system already has static+dynamic; user is image and/or text only.
 * Photo chef → image only. Skill → text only.
 */
function buildInlineUserParts(input: MultiAgentGenerateInput): ContentPart[] {
  const parts: ContentPart[] = [];
  if (input.image) parts.push(imagePart(input.image));
  const text =
    typeof input.userText === "string" ? input.userText.trim() : "";
  if (text.length > 0) parts.push({ text });
  if (parts.length === 0) {
    parts.push({ text: "" });
  }
  return parts;
}

/**
 * One Gemini JSON call with optional explicit context cache
 * keyed by (model, mode, target_lang, prompt_version).
 */
export async function generateMultiAgentJson(
  input: MultiAgentGenerateInput,
): Promise<{ parsed: unknown; usage: GeminiUsageSnapshot }> {
  const thinkingConfig = thinkingConfigForGeminiModel(input.modelName);
  const inlinePrompt = [
    input.staticInstruction,
    "",
    input.dynamicPreamble,
  ].join("\n");

  const cacheName = await getOrCreateContextCache(input.admin, input.ai, {
    model: input.modelName,
    mode: input.cacheMode,
    targetLangCode: input.targetLangCode,
    targetLangName: input.targetLangName,
    promptVersion: input.promptVersion,
    systemInstruction: input.staticInstruction,
  });

  async function runCached(cName: string) {
    return input.ai.models.generateContent({
      model: input.modelName,
      config: {
        cachedContent: cName,
        responseMimeType: "application/json",
        responseSchema: input.responseSchema,
        thinkingConfig,
      },
      contents: [
        {
          role: "user",
          parts: buildCachedUserParts(input),
        },
      ],
    });
  }

  async function runInline() {
    return input.ai.models.generateContent({
      model: input.modelName,
      config: {
        systemInstruction: [{ text: inlinePrompt }],
        responseMimeType: "application/json",
        responseSchema: input.responseSchema,
        thinkingConfig,
      },
      contents: [{ role: "user", parts: buildInlineUserParts(input) }],
    });
  }

  let result;
  try {
    if (cacheName) {
      logAiPromptFull(input.dynamicPreamble);
      try {
        result = await runCached(cacheName);
      } catch (err) {
        if (isContextCacheInvalidError(err)) {
          await invalidateContextCache(input.admin, cacheName);
          logAiPromptFull(inlinePrompt);
          result = await runInline();
        } else {
          throw err;
        }
      }
    } else {
      logAiPromptFull(inlinePrompt);
      result = await runInline();
    }
  } catch (err) {
    logAiGeminiGenerateContentError(err);
    throw err;
  }

  const usage = extractUsageFromGeminiResult(result);
  const out = logAiGeminiGenerateContentResult(result);
  let parsed: unknown;
  try {
    parsed = JSON.parse(out);
  } catch (e) {
    logAiResponseJsonParseFailure(out, e);
    throw new Error("parse");
  }
  return { parsed, usage };
}
