import type { Schema } from "@google/genai";
import { Type } from "@google/genai";

import { ALLOWED_UD_TYPES, isUdType, type UdType } from "./ud-codes";
import { appendJsonShapeBlock, DICTIONARY_JSON_SHAPE } from "./prompt-output-shapes";
import {
  contentCompletenessInstructionLines,
  internalConsistencyInstructionLines,
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
} from "./target-lang-instruction";
import type {
  DictionaryAnalysisPayload,
  DictionaryInflection,
  DictionarySenseAlternativesSection,
} from "./types";

const udEnum: Schema = {
  type: Type.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const inflSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    form: {
      type: Type.STRING,
      description:
        "SOURCE language: natural written surface for this pattern — NOT only the bare stem if articles, proclitics, auxiliaries, or minimal helper words are normally written with that inflection in this language (e.g. \"was watching\", \"the cats\", \"je suis allé\"). Same script as headword.",
    },
    glossInTarget: {
      type: Type.STRING,
      description:
        "TARGET language ONLY: the dominant / most common lexical translation of this exact `form` for the lemma's primary sense — no parentheses, no context-disambiguation paraphrases, not a grammar label.",
    },
    grammarNoteSource: {
      type: Type.STRING,
      description:
        'Canonical uppercase grammar code for UI localization, e.g. NOM_SG, ACC_SG, DAT_SG, ABL_SG, LOC_SG, GEN_SG, NOM_PL, PAST_PART, PRES_3SG. Use "" only when there is truly no useful label. Never natural-language prose.',
    },
  },
  required: ["form", "glossInTarget", "grammarNoteSource"],
};

const exSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    source: { type: Type.STRING },
    target: { type: Type.STRING },
    isFigurative: {
      type: Type.BOOLEAN,
      description:
        "True only when this example uses the headword figuratively/metaphorically.",
    },
  },
  required: ["source", "target", "isFigurative"],
};

const senseAlternativesSectionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    pos: {
      ...udEnum,
      description:
        "SOURCE-side part of speech for this bucket (same UD coarse tag family as udHeadCategory).",
    },
    glossesInTarget: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "TARGET language only: one short gloss per major sense for this POS; each array element is its own UI line (no full sentences).",
    },
  },
  required: ["pos", "glossesInTarget"],
};

export function buildDictionaryWordResponseSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      pronunciationRule: {
        type: Type.STRING,
        description: "How to pronounce in SOURCE language (IPA or conventional, slashes)",
      },
      udHeadCategory: udEnum,
      directTranslation: {
        type: Type.STRING,
        description:
          "TARGET only: ONE short dictionary-style gloss (typically 1–6 words) — the primary semantic equivalent of the headword for the chosen sense. Literal/core denotation; not a full sentence, not a long paraphrase, not a euphemism that hides the sense unless the source is euphemistic. Put register/tone/teaching prose in meaningExplanationTarget instead.",
      },
      meaningExplanationTarget: {
        type: Type.STRING,
        description:
          "TARGET only: If the prompt includes a parent sentence for disambiguation, use teaching prose (register, nuance, collocations) — NOT a second full translation. If there is NO parent sentence, MUST be exactly \"\" (empty) — use senseAlternativesByPos for alternates.",
      },
      senseAlternativesByPos: {
        type: Type.ARRAY,
        items: senseAlternativesSectionSchema,
        description:
          "With parent sentence in prompt: MUST be []. With NO parent: grouped alternate senses by POS — see prompt.",
      },
      isLemmaSurface: {
        type: Type.BOOLEAN,
        description: "True if the selected token is already the dictionary lemma/root form",
      },
      lemma: { type: Type.STRING, description: "Lemma / root form in source language" },
      inflections: {
        type: Type.ARRAY,
        items: inflSchema,
        description:
          "3–8 rows when the word inflects; [] only if truly invariable. Each row: form, glossInTarget, grammarNoteSource — see prompt.",
      },
      synonyms: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "Up to 5 SOURCE-language words/phrases that are **close in meaning** to the headword in this sense (near-synonyms / overlapping uses), not necessarily strict interchangeable synonyms; same script as headword. Omit pedantic duplicates.",
      },
      antonyms: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      examples: {
        type: Type.ARRAY,
        items: exSchema,
        description:
          "Up to 5 bilingual pairs; target must match source register including profanity (no sanitizing). If the headword has a common figurative/metaphorical use, include exactly one extra/final pair for that use and set isFigurative=true; otherwise all isFigurative=false.",
      },
      falseFriendsWarning: {
        type: Type.STRING,
        description: "Warning in TARGET language only, or empty",
      },
    },
    required: [
      "pronunciationRule",
      "udHeadCategory",
      "directTranslation",
      "meaningExplanationTarget",
      "senseAlternativesByPos",
      "isLemmaSurface",
      "lemma",
      "inflections",
      "synonyms",
      "antonyms",
      "examples",
      "falseFriendsWarning",
    ],
  } satisfies Schema;
}

export function buildDictionaryWordPrompt(input: {
  word: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
  parentSentence?: string;
}): string {
  const parentTrim = input.parentSentence?.trim() ?? "";
  const hasParent = parentTrim.length > 0;
  const ctx = hasParent
    ? [
        "Parent sentence (for disambiguation — e.g. bank river vs bank money):",
        '"""',
        parentTrim,
        '"""',
        "",
      ].join("\n")
    : "";

  const directVsMeaningBlock = hasParent
    ? [
        "directTranslation vs meaningExplanationTarget (critical):",
        "- `directTranslation` = the learner-facing **short lexical equivalent** in the TARGET language for this headword in the intended sense — what a bilingual dictionary prints as the **first gloss** (usually 1–6 words). It must match the **direct semantic content** of the headword for that sense (including degree of intensity/register when the word is coarse or technical — do not replace it with an unrelated soft euphemism unless the source itself is mild).",
        "- A parent sentence is given — choose the sense **supported by that context**.",
        "- For polysemous taboo words (e.g. \"fuck\"): if the parent shows **degree intensifier** use (\"as fuck\", \"so fucking\" + adjective), do NOT answer with a directed personal insult gloss in the target — use the intensifier / colloquial degree reading that matches that construction.",
        "- If the parent is an **exclamation** (e.g. \"Oh, fuck! I…\"), the headword is an interjection — `directTranslation` must be a target-language **profane exclamation** equivalent, NOT unrelated mild insults like Turkish \"aptal gibi\" (wrong meaning).",
        "- `meaningExplanationTarget` = **only** teaching prose: nuance, register, taboo level, typical subjects/objects, false-friend notes — **not** a second full translation and **not** a place to hide the gloss behind vague wording.",
        "- Never stuff explanatory sentences into `directTranslation`; never leave `directTranslation` vague while putting the real equivalent only inside `meaningExplanationTarget`.",
        "- `senseAlternativesByPos` MUST be exactly [] (an empty JSON array).",
        "",
      ]
    : [
        "No parent sentence — `directTranslation`, `udHeadCategory`, `meaningExplanationTarget`, and `senseAlternativesByPos` (critical):",
        "- `directTranslation` = the **statistically dominant** short gloss in the TARGET language for this headword (dictionary first-line sense). **Its part of speech in the SOURCE language must match `udHeadCategory`.** Example: if the most common standalone use of English \"run\" is verbal, `udHeadCategory` = VERB and the gloss must be a verb reading — not a nominalization unless that truly dominates.",
        "- `meaningExplanationTarget` MUST be exactly \"\" (empty string). Do not put sense lists or prose here.",
        "",
        "`senseAlternativesByPos` — structured alternate senses (TARGET strings only inside `glossesInTarget`):",
        "- MULTIPLE SENSES ENFORCEMENT: Do **not** output only `directTranslation` when the lemma is homonymous or heavily polysemous. Every **major** domain/register reading (medical vs legal vs everyday, etc.) and each common POS-specific sense must appear either under **another POS bucket** or in the **same-POS extra bucket** per the ordering rules below. If **≥3** well-established distinct senses exist (e.g. *bank*, *Abteilung*), include **at least three distinct TARGET gloss strings in total** across `directTranslation` plus all `glossesInTarget` entries — never pad with invented rare senses.",
        "- Goal: every **major** learner-relevant sense the headword can carry, grouped by **SOURCE part of speech** (`pos` uses the same UdType codes as `udHeadCategory`). Homonyms and big register shifts (e.g. geology vs music genre vs verb of motion) must appear somewhere — do **not** omit obvious categories such as **music genre** for ambiguous words like English \"rock\" when they are widely taught.",
        "- **Ordering (mandatory):**",
        "  1) **First**, emit one object per **different** POS than `udHeadCategory` that the headword can actually be in the SOURCE language, **each with its own `pos`**. Fixed order for those objects: VERB, then NOUN, then ADJ, then ADV, then AUX, then PRON, then any remaining UdType alphabetically. **Skip** a POS entirely if there is no useful distinct gloss for it.",
        "  2) **Last**, if the headword has **additional** major senses that share the **same** POS as `udHeadCategory` but are **not** the exact string in `directTranslation`, append **one** final object whose `pos` **equals** `udHeadCategory` and whose `glossesInTarget` lists **only** those extra same-POS senses (still no duplicate of `directTranslation` as a whole string; slash-joined near-synonyms inside one array element are OK).",
        "- Each `glossesInTarget` entry = one short gloss (typically 1–6 words), **one sense per array element** (the UI prints each element on its own line under that POS heading). No full sentences, no definitions.",
        "- Prefer **2–8** glosses per POS bucket when many senses exist; trim ultra-rare technical senses.",
        "",
        "Examples when there is no parent: prefer bilingual `examples` that illustrate the **dominant** sense in `directTranslation` (first pairs); you may add at most one contrasting pair for a clearly different major sense if it helps the learner.",
        "Figurative example rule: if the headword is commonly usable with a figurative/metaphorical meaning in the SOURCE language, `examples` MUST include exactly one figurative bilingual pair as the final item and that item MUST have `isFigurative: true`. Do not invent a figurative use if it is not natural; in that case every item has `isFigurative: false`.",
        "",
      ];

  return [
    "You are a lexicographer for multilingual learners.",
    "Return exactly ONE JSON object matching the schema. No markdown.",
    appendJsonShapeBlock(DICTIONARY_JSON_SHAPE),
    ctx,
    `Source (${input.sourceLang} / ${input.sourceLangName}), target (${input.targetLang} / ${input.targetLangName}).`,
    ...strictTargetLanguageInstructionLines(input.targetLang, input.targetLangName),
    ...registerFidelityInstructionLines(),
    ...contentCompletenessInstructionLines(),
    ...internalConsistencyInstructionLines(),
    "",
    "Dictionary inflection note rule: `inflections[].grammarNoteSource` is a canonical uppercase grammar code for UI localization (NOM_SG, ACC_SG, DAT_SG, ABL_SG, LOC_SG, GEN_SG, NOM_PL, PAST_PART, PRES_3SG, etc.), not source-language or target-language prose.",
    "",
    "Focus headword:",
    '"""',
    input.word,
    '"""',
    "",
    "pronunciationRule in the REAL language of the headword (see consistency rule below).",
    "udHeadCategory: coarse universal tag for the headword.",
    "",
    ...directVsMeaningBlock,
    "Consistency (critical): lemma, synonyms (near-synonyms list), antonyms, examples.source, and inflections.form must all be in the SAME language — the language the headword actually belongs to. `inflections[].grammarNoteSource` is the only machine-code inflection subfield; do not put natural-language grammar prose there.",
    "If the stated Source code could be wrong, still fill lemma/synonyms/antonyms/examples.source in that true language (match script and vocabulary; do not write English near-synonyms while claiming Vietnamese).",
    "synonyms (near-synonyms) / antonyms: that language only, max 5 each.",
    "examples: source sentences in SOURCE language; \"target\" column must be ONLY in the learner target language (see ISO above). If the source example is vulgar or insulting, the target example must preserve the same register — do not soften. Each item must include `isFigurative`; when a natural figurative/metaphorical use exists, the final example must be that use with `isFigurative: true`.",
    "falseFriendsWarning: in TARGET language only, or empty.",
    "",
    "inflections (required row shape — follow every time):",
    "- `form` (SOURCE): the **natural surface** learners would see in real text for that inflection — include **articles, auxiliaries, clitics, case-marked determiners, or other obligatory little words** when the language normally writes them with that form (e.g. English progressive: \"is running\" not only \"running\" if that row teaches the tense; French plural noun: \"les chats\" not only \"chats\" when the article is part of the taught pattern). If a bare single word is the normal citation form in that language, bare is OK.",
    "- `glossInTarget` (TARGET): **only** the **dominant dictionary gloss** for that exact `form` for the headword's main sense — faithful denotation, **no** grammar words, **no** parentheses, **no** rare contextual-only readings.",
    "- `grammarNoteSource`: canonical uppercase grammar code only (e.g. NOM_SG, ACC_SG, DAT_SG, ABL_SG, LOC_SG, GEN_SG, NOM_PL, PAST_PART, PRES_3SG). Never use source-language prose like \"Yalın Hali\" or target-language prose like \"Dative case\". Use \"\" only when no substantive label exists.",
    "- If `form` is vulgar/taboo, `glossInTarget` must match register (same coarse taboo level).",
    "- Include several useful contrasts when the lemma inflects (tenses, imperative, negation, agreement, etc.). Use [] only when the word is genuinely invariable with nothing useful to list.",
    "",
  ].join("\n");
}

function normalizeDictionaryInflectionRow(item: unknown): DictionaryInflection {
  if (typeof item !== "object" || item === null) {
    return { form: "", glossInTarget: "", grammarNoteSource: "" };
  }
  const x = item as Record<string, unknown>;
  const form = String(x.form ?? "").trim();
  const glossNew = String(x.glossInTarget ?? "").trim();
  const noteNew = String(x.grammarNoteSource ?? "").trim();
  if (glossNew.length > 0) {
    return { form, glossInTarget: glossNew, grammarNoteSource: noteNew };
  }
  const legacy = String(x.meaningInTarget ?? "").trim();
  if (!legacy) {
    return { form, glossInTarget: "", grammarNoteSource: "" };
  }
  const m = legacy.match(/^(.+?)\s+\(([^)]+)\)\s*$/);
  if (m) {
    return { form, glossInTarget: m[1].trim(), grammarNoteSource: m[2].trim() };
  }
  return { form, glossInTarget: legacy, grammarNoteSource: "" };
}

function normalizeSenseAlternatives(raw: unknown): DictionarySenseAlternativesSection[] {
  if (!Array.isArray(raw)) return [];
  const out: DictionarySenseAlternativesSection[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const x = item as Record<string, unknown>;
    const posRaw = String(x.pos ?? "X").toUpperCase().trim();
    const pos: UdType = isUdType(posRaw) ? posRaw : "X";
    const glosses = Array.isArray(x.glossesInTarget)
      ? x.glossesInTarget
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim())
          .filter((t) => t.length > 0)
          .slice(0, 12)
      : [];
    if (glosses.length === 0) continue;
    out.push({ pos, glossesInTarget: glosses });
  }
  return out;
}

export function normalizeDictionaryPayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  const infl = Array.isArray(o.inflections) ? o.inflections : [];
  const syn = Array.isArray(o.synonyms)
    ? o.synonyms.filter((x): x is string => typeof x === "string")
    : [];
  const ant = Array.isArray(o.antonyms)
    ? o.antonyms.filter((x): x is string => typeof x === "string")
    : [];
  const ex = Array.isArray(o.examples) ? o.examples : [];
  return {
    pronunciationRule: String(o.pronunciationRule ?? ""),
    udHeadCategory: String(o.udHeadCategory ?? "X").toUpperCase(),
    directTranslation: String(o.directTranslation ?? ""),
    meaningExplanationTarget: String(o.meaningExplanationTarget ?? ""),
    senseAlternativesByPos: normalizeSenseAlternatives(o.senseAlternativesByPos),
    isLemmaSurface: Boolean(o.isLemmaSurface),
    lemma: String(o.lemma ?? ""),
    inflections: infl.map((item) => normalizeDictionaryInflectionRow(item)),
    synonyms: syn.slice(0, 5),
    antonyms: ant.slice(0, 5),
    examples: ex
      .map((item) => {
        if (typeof item !== "object" || item === null) {
          return { source: "", target: "", isFigurative: false };
        }
        const e = item as Record<string, unknown>;
        return {
          source: String(e.source ?? ""),
          target: String(e.target ?? ""),
          isFigurative: Boolean(e.isFigurative),
        };
      })
      .slice(0, 6),
    falseFriendsWarning:
      o.falseFriendsWarning === null || o.falseFriendsWarning === undefined
        ? ""
        : String(o.falseFriendsWarning),
  };
}

export function isDictionaryAnalysisPayload(
  parsed: unknown,
): parsed is DictionaryAnalysisPayload {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  const keys = [
    "pronunciationRule",
    "udHeadCategory",
    "directTranslation",
    "meaningExplanationTarget",
    "senseAlternativesByPos",
    "lemma",
    "inflections",
    "synonyms",
    "antonyms",
    "examples",
  ] as const;
  for (const k of keys) {
    if (!(k in o)) return false;
  }
  if (typeof o.isLemmaSurface !== "boolean") return false;
  if (!Array.isArray(o.inflections)) return false;
  for (const infl of o.inflections) {
    if (typeof infl !== "object" || infl === null) return false;
    const r = infl as Record<string, unknown>;
    if (typeof r.form !== "string") return false;
    if (typeof r.glossInTarget !== "string") return false;
    if (typeof r.grammarNoteSource !== "string") return false;
  }
  if (!Array.isArray(o.senseAlternativesByPos)) return false;
  for (const row of o.senseAlternativesByPos) {
    if (typeof row !== "object" || row === null) return false;
    const r = row as Record<string, unknown>;
    if (typeof r.pos !== "string") return false;
    if (!Array.isArray(r.glossesInTarget)) return false;
    if (!r.glossesInTarget.every((g) => typeof g === "string")) return false;
    if (r.glossesInTarget.length === 0) return false;
  }
  return true;
}
