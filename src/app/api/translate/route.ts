import { getCorsHeaders } from "@/lib/cors";
import {
  buildLearnerAnalysisResponseSchema,
  isLearnerAnalysisJson,
  normalizeLearnerAnalysisPayload,
  type LearnerAnalysisJson,
} from "@/lib/learner-analysis";
import { isAllowedLanguage } from "@/lib/languages";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import {
  fetchTranslateProfileRow,
  getTargetLanguage,
} from "@/lib/settings-service";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  getRequestAuthTransportDebug,
  resolveRequestAuth,
} from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { ensureUserTracksWordAnalysis } from "@/lib/user-tracked-words";
import {
  detectSourceLangIso6391,
  getMaxVersion,
  getSourceLangDetectionDebug,
  getWordAnalysisV0Row,
  getWordAnalysisV0RowIfUniqueForTermAndTarget,
  hasWordAnalysisV0,
  incrementWordAnalysisViewCount,
  insertWordAnalysisRow,
  isLikelySingleWordForCache,
  normalizeSourceLangCode,
  normalizeTerm,
  resolveSourceLangForStorage,
} from "@/lib/word-analysis-store";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

const MAX_TEXT_LEN = 50000;
const TOKENS_PER_MILLION = 1_000_000;

export type { LearnerAnalysisJson };

type GeminiUsageMetadata = {
  promptTokenCount?: unknown;
  candidatesTokenCount?: unknown;
  totalTokenCount?: unknown;
};

function parsePricePer1M(raw: string | undefined): {
  value: number;
  valid: boolean;
} {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { value: 0, valid: false };
  }
  return { value: parsed, valid: true };
}

function toTokenCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    return 0;
  return Math.floor(value);
}

async function trackUserWordV0Row(
  log: ReturnType<typeof createRequestLogger>,
  admin: SupabaseClient,
  userId: string,
  term: string,
  sourceLangKey: string,
  targetLang: string,
): Promise<void> {
  const v0 = await getWordAnalysisV0Row(admin, term, sourceLangKey, targetLang);
  if (!v0 || v0.meaningJson.inputType !== "word") return;
  const r = await ensureUserTracksWordAnalysis(
    admin,
    userId,
    v0.id,
    v0.sourceLang,
  );
  if (!r.ok) {
    log.warn("translate_track_word_insert_fail", { message: r.message });
  }
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

function buildLearnerPrompt(
  targetLanguage: string,
  selectedText: string,
): string {
  return [
    "You are an expert language tutor. The learner selected text on a webpage.",
    "Return exactly ONE JSON object matching the response schema. No markdown, no commentary outside JSON.",
    "",
    "Infer the SOURCE language of the selection (the language the text is written in).",
    `The learner-facing explanations and glosses use ISO code "${targetLanguage}".`,
    `The JSON field "targetLanguage" MUST be exactly "${targetLanguage}" (same code as here).`,
    "",
    "Also set:",
    '- "sourceLanguage": the detected SOURCE language as ISO 639-1 (two lowercase letters: en, de, tr, fr, es, …). Must match the actual language of the selection.',
    '- "sourceLanguageName": the detected SOURCE language written as native speakers usually write that language\'s name (endonym or standard form: e.g. English, Türkçe, español, Deutsch, 日本語).',
    `- \"targetLanguageName\": the learner language's name as native speakers write it for code "${targetLanguage}" (e.g. tr → Türkçe, en → English, de → Deutsch, fr → français).`,
    "",
    'Set "inputType" to one of: "word" | "sentence" | "multiple".',
    "- TYPE word: a single word, idiom, or short lexical chunk.",
    "- TYPE sentence: one sentence or long clause to analyze as a unit.",
    "- TYPE multiple: several sentences or a paragraph; the main need is a full translation.",
    "",
    'Always include every schema key. Use empty string "" or empty arrays [] for parts that do not apply.',
    "",
    "GLOBAL — learner language for all explanations:",
    "Any explanatory prose anywhere (meaning, grammar, optional notes) MUST be written in the learner language matching targetLanguage.",
    'For analysis.breakdown.parts: "label", "segmentTranslation", and "gloss" are in the learner language; "span" is an exact substring copied from "original" (source language).',
    "",
    'FIELD-BY-FIELD LANGUAGE (SOURCE = language of the selection / "original"; LEARNER = targetLanguage):',
    "",
    "SOURCE only — real lexical material as written in the source language (no learner-language wording inside these strings):",
    '- "sourcePronunciation" (TYPE word only): how to pronounce the headword in the SOURCE language—IPA or that language’s usual phonetic style, in slashes (e.g. English /ˈfæmɪli/, French /ɔ̃.bɔ.ʃɑ̃.pjɔ̃/). Must not be in the learner/target language. For TYPE sentence or multiple use "".',
    "- analysis.synonyms: other words or short phrases in SOURCE that are close in meaning to the head expression.",
    '- analysis.collocations: CRITICAL — typical multi-word chunks in SOURCE where the headword naturally appears (e.g. if the word is English "important", use English strings like "an important decision", "play an important role"). Never put Turkish (or learner-language) phrases in this array. Learners need to see authentic source-language usage.',
    "- analysis.antonyms: opposite or contrasting words/phrases in SOURCE.",
    "- examples[].source: full example sentences or clauses in SOURCE.",
    "- analysis.variation (sentence type): one full alternative sentence in SOURCE.",
    "",
    "LEARNER only:",
    '- analysis.meaning, "translation" (when used), and each breakdown.parts[].label, breakdown.parts[].segmentTranslation, and breakdown.parts[].gloss.',
    '- analysis.grammar: only for TYPE word (POS, register, etc. in learner language). For TYPE sentence always "" — do not duplicate breakdown tooltips as a flat grammar list.',
    "",
    "BOTH languages, paired (explanatory layout):",
    '- examples[]: each item has "source" in SOURCE and "target" in LEARNER (natural translation or gloss of that line). This is the right place for source + learner together—not inside synonyms/collocations/antonyms arrays.',
    "",
    'Sanity check for TYPE word: if "original" is English, synonyms/collocations/antonyms entries must be English (or whatever the source language is), not Turkish/targetLanguage strings.',
    "",
    'Field "translation" (when non-empty): always the NATURAL, idiomatic rendering in the learner language—how a fluent speaker would say it. Do NOT give word-for-word or calqued word order if that would be unnatural or confusing; preserve meaning and register (formal/colloquial) appropriately. Word-level glosses belong in meaning, grammar, or breakdown—not in translation.',
    "",
    '"original": verbatim user selection.',
    "",
    'When inputType is "sentence", analysis.breakdown.parts must be rich, ordered left-to-right through "original":',
    '- Each part: "span" = exact contiguous copy from "original" (include spaces/punctuation as needed); parts should tile the sentence with minimal gaps.',
    '- "label" = short role name in LEARNER language (e.g. Subject, Verb).',
    '- "segmentTranslation" = natural short rendering of that span in LEARNER language (e.g. English "together" → Turkish "birlikte").',
    '- "gloss" = brief grammatical/contextual explanation in LEARNER language for the tooltip (how it fits in the sentence).',
    '- Order parts as they appear in "original". If a substring repeats, prefer a longer distinctive span to avoid ambiguity.',
    "For word or multiple: breakdown.parts = [].",
    "analysis.variation: one natural paraphrase in the SOURCE language with the same meaning.",
    "",
    "BY inputType:",
    '- word: meaning & grammar in learner language; synonyms/collocations/antonyms strictly in SOURCE (especially collocations: real source-language chunks); ~2 example pairs (source + learner); translation optional one natural gloss or ""; sourcePronunciation filled as above (never "" for a normal content word unless truly unpronounceable).',
    '- sentence: full natural translation in learner language; breakdown.parts + variation in source; analysis.grammar = "" ; examples optional; sourcePronunciation "".',
    '- multiple: full natural translation in learner language (whole passage reads fluently); leave analysis strings/arrays and examples empty unless briefly useful; sourcePronunciation "".',
    "",
    "Do not invent facts; if unsure, say so briefly in the learner language.",
    "",
    "Selected text:",
    '"""',
    selectedText,
    '"""',
  ].join("\n");
}

export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const started = performance.now();
  log.info("translate_post_start", { path: "/api/translate" });
  log.info("translate_auth_transport", getRequestAuthTransportDebug(request));

  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
  const inputPrice = parsePricePer1M(process.env.GEMINI_INPUT_PRICE_PER_1M_USD);
  const outputPrice = parsePricePer1M(
    process.env.GEMINI_OUTPUT_PRICE_PER_1M_USD,
  );
  const inputPricePer1MUsd = inputPrice.value;
  const outputPricePer1MUsd = outputPrice.value;
  const pricingConfigured = inputPrice.valid && outputPrice.valid;
  if (!apiKey) {
    log.error("translate_missing_gemini_key", undefined);
    return NextResponse.json(
      { ok: false, error: "Server configuration is incomplete." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    log.warn("translate_invalid_json");
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const text =
    typeof body === "object" &&
    body !== null &&
    "text" in body &&
    typeof (body as { text: unknown }).text === "string"
      ? (body as { text: string }).text.trim()
      : null;

  const refresh =
    typeof body === "object" &&
    body !== null &&
    "refresh" in body &&
    (body as { refresh: unknown }).refresh === true;

  if (!text) {
    log.warn("translate_missing_text");
    return NextResponse.json(
      { ok: false, error: "Text is required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (text.length > MAX_TEXT_LEN) {
    log.warn("translate_text_too_long", { length: text.length });
    return NextResponse.json(
      { ok: false, error: `Text must be at most ${MAX_TEXT_LEN} characters.` },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  log.info("translate_input_summary", {
    textLength: text.length,
    textPreview: text.slice(0, 80),
  });

  let auth: Awaited<ReturnType<typeof resolveRequestAuth>> | null = null;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
  }

  if (!auth) {
    log.warn("translate_no_supabase");
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const { supabase, user, authSource } = auth;
  log.info("translate_auth_resolved", {
    authSource,
    authenticated: user !== null,
  });

  if (!user) {
    log.warn("translate_unauthenticated", {
      authSource,
      hasAuthorizationHeader: request.headers.has("authorization"),
    });
    return NextResponse.json(
      { ok: false, error: "Please sign in to use translation." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const bodyTargetRaw =
    typeof body === "object" &&
    body !== null &&
    "targetLanguage" in body &&
    typeof (body as { targetLanguage: unknown }).targetLanguage === "string"
      ? (body as { targetLanguage: string }).targetLanguage.trim()
      : "";

  if (bodyTargetRaw !== "" && !isAllowedLanguage(bodyTargetRaw)) {
    log.warn("translate_invalid_target_language", { bodyTargetRaw });
    return NextResponse.json(
      { ok: false, error: "Invalid target language." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  let targetLanguage: string;
  let targetLanguageSource: "body" | "profile";
  try {
    if (bodyTargetRaw !== "") {
      targetLanguage = bodyTargetRaw;
      targetLanguageSource = "body";
    } else {
      let resolved: string | null = null;
      const { data: profile, error: profileErr } =
        await fetchTranslateProfileRow(supabase, user.id);
      if (!profileErr && profile?.preferred_language) {
        resolved = profile.preferred_language;
      }
      if (!resolved) {
        resolved = await getTargetLanguage();
      }
      targetLanguage = resolved ?? "en";
      targetLanguageSource = "profile";
    }
    log.info("translate_target_language", {
      targetLanguage,
      targetLanguageSource,
    });
  } catch (e) {
    log.error("translate_settings_read_fail", e);
    return NextResponse.json(
      { ok: false, error: "Could not read language setting." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const admin = getAdminClient();
  const singleWordCandidate = isLikelySingleWordForCache(text);

  if (!refresh && singleWordCandidate && admin) {
    const term = normalizeTerm(text);
    const detection = getSourceLangDetectionDebug(text);
    const detected = detection.iso6391;

    log.info("translate_word_cache_probe", {
      term,
      targetLanguage,
      francIso6393: detection.franc6393,
      mappedSourceLangIso6391: detected,
    });

    let cachedRow = detected
      ? await getWordAnalysisV0Row(admin, term, detected, targetLanguage)
      : null;

    if (detected && !cachedRow) {
      log.info("translate_word_cache_miss", {
        reason: "no_row_for_key",
        term,
        sourceLangQuery: detected,
        targetLanguage,
      });
    } else if (!detected) {
      log.info("translate_word_cache_detector_gap", {
        detail:
          detection.franc6393 === "und"
            ? "franc_undetermined"
            : "iso6393_to_6391_unmapped",
        francIso6393: detection.franc6393,
        term,
        targetLanguage,
      });
    }

    if (!cachedRow) {
      const uniqueFallback = await getWordAnalysisV0RowIfUniqueForTermAndTarget(
        admin,
        term,
        targetLanguage,
      );
      if (uniqueFallback) {
        cachedRow = uniqueFallback;
        log.info("translate_word_cache_hit", {
          term,
          targetLanguage,
          resolution: "unique_v0_for_term_and_target",
          sourceLangPrimaryQuery: detected,
          sourceLangStored: cachedRow.sourceLang,
          wordAnalysisId: cachedRow.id,
        });
      } else if (!detected) {
        log.info("translate_word_cache_bypass", {
          reason: "no_row_after_detector_gap",
          term,
          targetLanguage,
        });
      }
    } else {
      log.info("translate_word_cache_hit", {
        term,
        targetLanguage,
        resolution: "primary_source_lang_key",
        sourceLangQuery: detected,
        sourceLangStored: cachedRow.sourceLang,
        wordAnalysisId: cachedRow.id,
      });
    }

    if (cachedRow) {
      if (cachedRow.meaningJson.inputType === "word") {
        const tr = await ensureUserTracksWordAnalysis(
          admin,
          user.id,
          cachedRow.id,
          cachedRow.sourceLang,
        );
        if (!tr.ok) {
          log.warn("translate_track_word_insert_fail", { message: tr.message });
        }
      }
      if (cachedRow.meaningJson.inputType === "word") {
        const vc = await incrementWordAnalysisViewCount(
          admin,
          term,
          cachedRow.sourceLang,
          targetLanguage,
        );
        if (!vc.ok) {
          log.warn("translate_word_analysis_view_count_fail", {
            message: vc.error,
          });
        }
      }
      const normalizedCache = normalizeLearnerAnalysisPayload(
        cachedRow.meaningJson,
      );
      const cachePayload = isLearnerAnalysisJson(normalizedCache)
        ? normalizedCache
        : cachedRow.meaningJson;
      if (!isLearnerAnalysisJson(normalizedCache)) {
        log.warn("translate_cache_payload_shape", {
          wordAnalysisId: cachedRow.id,
        });
      }
      log.info("translate_pricing", {
        model: modelName,
        fromCache: true,
        pricingConfigured,
        promptTokenCount: 0,
        candidatesTokenCount: 0,
        totalTokenCount: 0,
        inputPricePer1MUsd,
        outputPricePer1MUsd,
        inputCostUsd: 0,
        outputCostUsd: 0,
        totalCostUsd: 0,
      });
      return NextResponse.json(
        { ok: true, data: cachePayload, fromCache: true },
        { headers: getCorsHeaders(request) },
      );
    }
  } else if (!refresh && singleWordCandidate && !admin) {
    log.warn("translate_word_cache_bypass", {
      reason: "admin_client_unavailable",
      term: normalizeTerm(text),
      targetLanguage,
    });
  } else if (refresh) {
    log.info("translate_word_cache_bypass", { reason: "refresh_requested" });
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: buildLearnerAnalysisResponseSchema(),
      },
    });

    const prompt = buildLearnerPrompt(targetLanguage, text);
    log.info("translate_gemini_prompt_full", {
      targetLanguage,
      promptCharLength: prompt.length,
      prompt,
    });

    const result = await model.generateContent(prompt);
    const usageMetadata = (
      result.response as { usageMetadata?: GeminiUsageMetadata }
    ).usageMetadata;
    const promptTokenCount = toTokenCount(usageMetadata?.promptTokenCount);
    const candidatesTokenCount = toTokenCount(
      usageMetadata?.candidatesTokenCount,
    );
    const totalTokenCount =
      toTokenCount(usageMetadata?.totalTokenCount) ||
      promptTokenCount + candidatesTokenCount;
    const inputCostUsd =
      (promptTokenCount / TOKENS_PER_MILLION) * inputPricePer1MUsd;
    const outputCostUsd =
      (candidatesTokenCount / TOKENS_PER_MILLION) * outputPricePer1MUsd;
    const totalCostUsd = inputCostUsd + outputCostUsd;
    log.info("translate_pricing", {
      model: modelName,
      fromCache: false,
      pricingConfigured,
      promptTokenCount,
      candidatesTokenCount,
      totalTokenCount,
      inputPricePer1MUsd,
      outputPricePer1MUsd,
      inputCostUsd,
      outputCostUsd,
      totalCostUsd,
    });
    const out = result.response.text();
    log.info("translate_gemini_raw_length", { length: out?.length ?? 0 });

    let parsed: unknown;
    try {
      parsed = JSON.parse(out);
    } catch (e) {
      log.error("translate_json_parse_fail", e, {
        snippet: out?.slice(0, 200),
      });
      return NextResponse.json(
        { ok: false, error: "Could not parse the response." },
        { status: 502, headers: getCorsHeaders(request) },
      );
    }

    parsed = normalizeLearnerAnalysisPayload(parsed);

    if (!isLearnerAnalysisJson(parsed)) {
      log.warn("translate_schema_mismatch", {
        parsedPreview: JSON.stringify(parsed).slice(0, 200),
      });
      return NextResponse.json(
        { ok: false, error: "Invalid analysis response." },
        { status: 502, headers: getCorsHeaders(request) },
      );
    }

    const payload: LearnerAnalysisJson = parsed;

    const a = payload.analysis;
    log.info("translate_ok", {
      ms: Math.round(performance.now() - started),
      inputType: payload.inputType,
      targetLanguage: payload.targetLanguage,
      sourceLanguage: payload.sourceLanguage,
      sourceLanguageName: payload.sourceLanguageName.slice(0, 40),
      targetLanguageName: payload.targetLanguageName.slice(0, 40),
      lens: {
        originalLen: payload.original.length,
        translationLen: payload.translation.length,
        meaningLen: a.meaning.length,
        grammarLen: a.grammar.length,
        synonymsN: a.synonyms.length,
        collocationsN: a.collocations.length,
        antonymsN: a.antonyms.length,
        breakdownPartsN: a.breakdown.parts.length,
        variationLen: a.variation.length,
        examplesN: payload.examples.length,
      },
    });

    if (payload.inputType === "word" && admin) {
      const term = normalizeTerm(payload.original);
      const sl = resolveSourceLangForStorage(
        payload.original,
        payload.sourceLanguage,
      );
      const tl = normalizeSourceLangCode(targetLanguage);
      const modelSl = normalizeSourceLangCode(payload.sourceLanguage);
      const detected = detectSourceLangIso6391(payload.original);
      if (detected && detected !== modelSl) {
        log.warn("translate_source_lang_detect_mismatch", {
          detected,
          model: modelSl,
        });
      }

      if (refresh) {
        const v0Exists = await hasWordAnalysisV0(admin, term, sl, tl);
        if (v0Exists) {
          const maxV = await getMaxVersion(admin, term, sl, tl);
          const nextV = maxV + 1;
          const ins = await insertWordAnalysisRow(admin, {
            term,
            sourceLang: sl,
            targetLang: tl,
            meaningJson: payload,
            version: nextV,
            isPremium: true,
          });
          if (!ins.ok) {
            log.error("translate_word_analysis_insert_fail", ins.error);
          }
        } else {
          const ins = await insertWordAnalysisRow(admin, {
            term,
            sourceLang: sl,
            targetLang: tl,
            meaningJson: payload,
            version: 0,
            isPremium: false,
          });
          if (!ins.ok) {
            log.error("translate_word_analysis_insert_fail", ins.error);
          }
        }
      } else {
        const ins = await insertWordAnalysisRow(admin, {
          term,
          sourceLang: sl,
          targetLang: tl,
          meaningJson: payload,
          version: 0,
          isPremium: false,
        });
        if (!ins.ok) {
          log.error("translate_word_analysis_insert_fail", ins.error);
        }
      }

      await trackUserWordV0Row(log, admin, user.id, term, sl, tl);

      const vc = await incrementWordAnalysisViewCount(admin, term, sl, tl);
      if (!vc.ok) {
        log.warn("translate_word_analysis_view_count_fail", {
          message: vc.error,
        });
      }
    }

    return NextResponse.json(
      { ok: true, data: payload, fromCache: false },
      { headers: getCorsHeaders(request) },
    );
  } catch (e) {
    log.error("translate_gemini_fail", e);
    return NextResponse.json(
      { ok: false, error: "Analysis service is unavailable." },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }
}
