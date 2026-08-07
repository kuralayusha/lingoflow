import type { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { GeminiUsageSnapshot } from "@/lib/ai-token-consumption";
import { isClassifyResult } from "@/lib/translate-prompts";
import type { ClassifyResult } from "@/lib/translate-prompts/types";
import {
  aggregateSkillResults,
  sumUsageSnapshots,
  type SkillRunResult,
} from "./aggregate";
import {
  buildChefDynamicPreamble,
  buildChefResponseSchema,
  buildChefStaticInstruction,
  buildPhotoChefDynamicPreamble,
  buildPhotoChefResponseSchema,
  buildPhotoChefStaticInstruction,
  normalizeChefPayload,
  normalizePhotoChefPayload,
} from "./chef";
import {
  generateMultiAgentJson,
  type MultiAgentImagePart,
} from "./generate";
import {
  multiAgentCacheMode,
  resolveSkillsForContentType,
  type TranslateSkillId,
} from "./skills";
import {
  logMultiAgentAgentsSummary,
  logMultiAgentChefPlan,
  logMultiAgentSkillResult,
  logMultiAgentSkillStart,
} from "./log";
import {
  buildSkillDynamicPreamble,
  buildSkillResponseSchema,
  buildSkillStaticInstruction,
} from "./skill-prompts";
import { MULTI_AGENT_PROMPT_VERSION } from "./version";

export type MultiAgentProgressEvent = {
  ok: true;
  phase: "skill_partial";
  skill: TranslateSkillId;
  skillOk: boolean;
  data?: unknown;
  pipeline: "multi_agent";
};

export type MultiAgentClassifiedEvent = {
  ok: true;
  phase: "classified";
  kind: ClassifyResult["content_type"];
  sourceLang: string;
  targetLang: string;
  skills: TranslateSkillId[];
  pipeline: "multi_agent";
  /** Photo path only — OCR / extracted source text */
  extractedText?: string;
};

export type MultiAgentOrchestratorInput = {
  admin: SupabaseClient | null;
  ai: GoogleGenAI;
  modelName: string;
  text: string;
  targetLangCode: string;
  targetLangName: string;
  sourceLangRanking: { lang: string; percent: number }[];
  preferredSourceLang?: string | null;
  parentSentence?: string;
  /**
   * Fired as soon as chef finishes (before skills) so NDJSON clients can
   * update meta early (badge / photo extractedText) while skills run.
   */
  onClassified?: (event: MultiAgentClassifiedEvent) => void;
  onProgress?: (event: MultiAgentProgressEvent) => void;
};

export type MultiAgentPhotoOrchestratorInput = Omit<
  MultiAgentOrchestratorInput,
  "text"
> & {
  image: MultiAgentImagePart;
};

export type MultiAgentOrchestratorResult =
  | {
      ok: true;
      classified: ClassifyResult;
      nested: unknown;
      skills: TranslateSkillId[];
      skillResults: SkillRunResult[];
      /** Photo path: verbatim extracted source text used for skills */
      extractedText?: string;
      usage: {
        promptTokenCount: number;
        candidatesTokenCount: number;
        cachedContentTokenCount: number;
        thoughtTokenCount: number;
        hasThoughtTokens: boolean;
        last: GeminiUsageSnapshot | null;
      };
    }
  | {
      ok: false;
      error:
        | "invalid_chef"
        | "invalid_selection"
        | "no_text_in_image"
        | "aggregate_failed"
        | "parse"
        | "unavailable";
      usage?: {
        promptTokenCount: number;
        candidatesTokenCount: number;
        cachedContentTokenCount: number;
        thoughtTokenCount: number;
        hasThoughtTokens: boolean;
        last: GeminiUsageSnapshot | null;
      };
    };

type SkillRunnerInput = {
  admin: SupabaseClient | null;
  ai: GoogleGenAI;
  modelName: string;
  text: string;
  targetLangCode: string;
  targetLangName: string;
  parentSentence?: string;
};

async function runOneSkill(
  input: SkillRunnerInput,
  skillId: TranslateSkillId,
  contentType: ClassifyResult["content_type"],
  sourceLang: string,
): Promise<SkillRunResult> {
  logMultiAgentSkillStart(skillId, contentType);
  try {
    const staticInstruction = buildSkillStaticInstruction(skillId, {
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
    });
    const dynamicPreamble = buildSkillDynamicPreamble(skillId, {
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
      sourceLang,
      contentType,
      parentSentence: input.parentSentence,
    });
    const { parsed, usage } = await generateMultiAgentJson({
      admin: input.admin,
      ai: input.ai,
      modelName: input.modelName,
      cacheMode: multiAgentCacheMode(skillId),
      promptVersion: MULTI_AGENT_PROMPT_VERSION,
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
      staticInstruction,
      dynamicPreamble,
      userText: input.text,
      responseSchema: buildSkillResponseSchema(skillId, contentType),
    });
    logMultiAgentSkillResult(skillId, contentType, true);
    return { skillId, ok: true, data: parsed, usage };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const error = msg === "parse" ? "parse" : msg;
    logMultiAgentSkillResult(skillId, contentType, false, error);
    return {
      skillId,
      ok: false,
      data: null,
      usage: null,
      error,
    };
  }
}

async function runSkillsParallel(args: {
  input: SkillRunnerInput;
  skills: TranslateSkillId[];
  contentType: ClassifyResult["content_type"];
  sourceLang: string;
  onProgress?: (event: MultiAgentProgressEvent) => void;
}): Promise<SkillRunResult[]> {
  return Promise.all(
    args.skills.map(async (skillId) => {
      const r = await runOneSkill(
        args.input,
        skillId,
        args.contentType,
        args.sourceLang,
      );
      args.onProgress?.({
        ok: true,
        phase: "skill_partial",
        skill: r.skillId,
        skillOk: r.ok,
        ...(r.ok ? { data: r.data } : {}),
        pipeline: "multi_agent",
      });
      return r;
    }),
  );
}

/**
 * Chef classify → Promise.all(skills) → aggregate nested payload.
 * Emits classified as soon as chef succeeds; then skill_partial events.
 */
export async function runMultiAgentTranslate(
  input: MultiAgentOrchestratorInput,
): Promise<MultiAgentOrchestratorResult> {
  const usages: (GeminiUsageSnapshot | null)[] = [];

  let chefParsed: unknown;
  let chefUsage: GeminiUsageSnapshot;
  try {
    const chefStatic = buildChefStaticInstruction({
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
    });
    const chefDynamic = buildChefDynamicPreamble({
      sourceLangRanking: input.sourceLangRanking,
      preferredSourceLang: input.preferredSourceLang,
    });
    const chefOut = await generateMultiAgentJson({
      admin: input.admin,
      ai: input.ai,
      modelName: input.modelName,
      cacheMode: multiAgentCacheMode("chef"),
      promptVersion: MULTI_AGENT_PROMPT_VERSION,
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
      staticInstruction: chefStatic,
      dynamicPreamble: chefDynamic,
      userText: input.text,
      responseSchema: buildChefResponseSchema(),
    });
    chefParsed = chefOut.parsed;
    chefUsage = chefOut.usage;
    usages.push(chefUsage);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: msg === "parse" ? "parse" : "unavailable",
      usage: sumUsageSnapshots(usages),
    };
  }

  const chef = normalizeChefPayload(chefParsed);
  if (!chef || !isClassifyResult(chef)) {
    return {
      ok: false,
      error: "invalid_chef",
      usage: sumUsageSnapshots(usages),
    };
  }

  if (!chef.isValid) {
    return {
      ok: false,
      error: "invalid_selection",
      usage: sumUsageSnapshots(usages),
    };
  }

  const skills = resolveSkillsForContentType(chef.content_type, chef.skills);
  const classified: ClassifyResult = {
    isValid: chef.isValid,
    source_lang: chef.source_lang,
    content_type: chef.content_type,
    isPrivate: chef.isPrivate,
  };

  logMultiAgentChefPlan({
    contentType: chef.content_type,
    sourceLang: chef.source_lang,
    skills,
    path: "text",
  });

  input.onClassified?.({
    ok: true,
    phase: "classified",
    kind: chef.content_type,
    sourceLang: chef.source_lang,
    targetLang: input.targetLangCode,
    skills,
    pipeline: "multi_agent",
  });

  const skillResults = await runSkillsParallel({
    input: {
      admin: input.admin,
      ai: input.ai,
      modelName: input.modelName,
      text: input.text,
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
      parentSentence: input.parentSentence,
    },
    skills,
    contentType: chef.content_type,
    sourceLang: chef.source_lang,
    onProgress: input.onProgress,
  });
  for (const r of skillResults) {
    usages.push(r.usage);
  }

  const skillOk = Object.fromEntries(
    skillResults.map((r) => [r.skillId, r.ok]),
  );

  const { nested, missingRequired } = aggregateSkillResults(
    chef.content_type,
    skillResults,
  );
  if (nested === null || missingRequired.length > 0) {
    logMultiAgentAgentsSummary({
      contentType: chef.content_type,
      skills,
      skillOk,
      path: "text",
    });
    return {
      ok: false,
      error: "aggregate_failed",
      usage: sumUsageSnapshots(usages),
    };
  }

  logMultiAgentAgentsSummary({
    contentType: chef.content_type,
    skills,
    skillOk,
    path: "text",
  });

  return {
    ok: true,
    classified,
    nested,
    skills,
    skillResults,
    usage: sumUsageSnapshots(usages),
  };
}

/**
 * Photo chef (image → extractedSourceText + classify + skills) →
 * reuse text skills on extracted text → same aggregate.
 */
export async function runMultiAgentTranslatePhoto(
  input: MultiAgentPhotoOrchestratorInput,
): Promise<MultiAgentOrchestratorResult> {
  const usages: (GeminiUsageSnapshot | null)[] = [];

  let chefParsed: unknown;
  try {
    const chefStatic = buildPhotoChefStaticInstruction({
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
    });
    const chefDynamic = buildPhotoChefDynamicPreamble({
      sourceLangRanking: input.sourceLangRanking,
      preferredSourceLang: input.preferredSourceLang,
    });
    const chefOut = await generateMultiAgentJson({
      admin: input.admin,
      ai: input.ai,
      modelName: input.modelName,
      cacheMode: multiAgentCacheMode("photo_chef"),
      promptVersion: MULTI_AGENT_PROMPT_VERSION,
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
      staticInstruction: chefStatic,
      dynamicPreamble: chefDynamic,
      image: input.image,
      responseSchema: buildPhotoChefResponseSchema(),
    });
    chefParsed = chefOut.parsed;
    usages.push(chefOut.usage);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: msg === "parse" ? "parse" : "unavailable",
      usage: sumUsageSnapshots(usages),
    };
  }

  const chef = normalizePhotoChefPayload(chefParsed);
  if (!chef || !isClassifyResult(chef)) {
    return {
      ok: false,
      error: "invalid_chef",
      usage: sumUsageSnapshots(usages),
    };
  }

  const extractedText = chef.extractedSourceText.trim();
  if (!chef.isValid || extractedText.length === 0) {
    return {
      ok: false,
      error: "no_text_in_image",
      usage: sumUsageSnapshots(usages),
    };
  }

  const skills = resolveSkillsForContentType(chef.content_type, chef.skills);
  const classified: ClassifyResult = {
    isValid: chef.isValid,
    source_lang: chef.source_lang,
    content_type: chef.content_type,
    isPrivate: chef.isPrivate,
  };

  logMultiAgentChefPlan({
    contentType: chef.content_type,
    sourceLang: chef.source_lang,
    skills,
    path: "photo",
  });

  input.onClassified?.({
    ok: true,
    phase: "classified",
    kind: chef.content_type,
    sourceLang: chef.source_lang,
    targetLang: input.targetLangCode,
    skills,
    pipeline: "multi_agent",
    extractedText,
  });

  const skillResults = await runSkillsParallel({
    input: {
      admin: input.admin,
      ai: input.ai,
      modelName: input.modelName,
      text: extractedText,
      targetLangCode: input.targetLangCode,
      targetLangName: input.targetLangName,
      parentSentence: input.parentSentence,
    },
    skills,
    contentType: chef.content_type,
    sourceLang: chef.source_lang,
    onProgress: input.onProgress,
  });
  for (const r of skillResults) {
    usages.push(r.usage);
  }

  const skillOk = Object.fromEntries(
    skillResults.map((r) => [r.skillId, r.ok]),
  );

  const { nested, missingRequired } = aggregateSkillResults(
    chef.content_type,
    skillResults,
  );
  if (nested === null || missingRequired.length > 0) {
    logMultiAgentAgentsSummary({
      contentType: chef.content_type,
      skills,
      skillOk,
      path: "photo",
      extractedLen: extractedText.length,
    });
    return {
      ok: false,
      error: "aggregate_failed",
      usage: sumUsageSnapshots(usages),
    };
  }

  logMultiAgentAgentsSummary({
    contentType: chef.content_type,
    skills,
    skillOk,
    path: "photo",
    extractedLen: extractedText.length,
  });

  return {
    ok: true,
    classified,
    nested,
    skills,
    skillResults,
    extractedText,
    usage: sumUsageSnapshots(usages),
  };
}
