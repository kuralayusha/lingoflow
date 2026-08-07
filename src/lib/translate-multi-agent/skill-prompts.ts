import type { Schema } from "@google/genai";
import { Type } from "@google/genai";

import { ALLOWED_UD_TYPES } from "@/lib/translate-prompts/ud-codes";
import { buildParagraphResponseSchema } from "@/lib/translate-prompts/paragraph";
import {
  MORPHEME_TYPES,
  REGISTER_LEVELS,
  TYPOLOGY_TAGS,
} from "@/lib/translate-prompts/grammar-contract";
import {
  registerFidelityInstructionLines,
  strictTargetLanguageInstructionLines,
  wordBranchFieldLanguageInstructionLines,
} from "@/lib/translate-prompts/target-lang-instruction";
import type { TranslateContentType } from "@/lib/translate-prompts/types";
import type { TranslateSkillId } from "./skills";

const udEnum: Schema = {
  type: Type.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const sentencePartSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    udType: udEnum,
    originalSpan: { type: Type.STRING },
    segmentTranslations: { type: Type.ARRAY, items: { type: Type.STRING } },
    gloss: { type: Type.STRING },
    isEmphasis: { type: Type.BOOLEAN },
    roleLabel: { type: Type.STRING },
  },
  required: [
    "udType",
    "originalSpan",
    "segmentTranslations",
    "gloss",
    "isEmphasis",
    "roleLabel",
  ],
};

const phrasePartSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    udType: udEnum,
    originalSpan: { type: Type.STRING },
    segmentTranslations: { type: Type.ARRAY, items: { type: Type.STRING } },
    gloss: { type: Type.STRING },
    isEmphasis: { type: Type.BOOLEAN },
  },
  required: [
    "udType",
    "originalSpan",
    "segmentTranslations",
    "gloss",
    "isEmphasis",
  ],
};

export type SkillPromptContext = {
  targetLangCode: string;
  targetLangName: string;
  sourceLang: string;
  contentType: TranslateContentType;
  parentSentence?: string;
};

function sharedLearnerLines(ctx: SkillPromptContext): string[] {
  return [
    ...strictTargetLanguageInstructionLines(
      ctx.targetLangCode,
      ctx.targetLangName,
    ),
    ...registerFidelityInstructionLines(),
  ];
}

export function buildSkillStaticInstruction(
  skillId: TranslateSkillId,
  ctx: Pick<SkillPromptContext, "targetLangCode" | "targetLangName">,
): string {
  const base = [
    `You are the LingoFlow specialist skill: ${skillId}.`,
    "Output ONLY one JSON object matching the response schema. No markdown.",
    `Learner TARGET: ${ctx.targetLangName} (ISO ${ctx.targetLangCode}).`,
    ...strictTargetLanguageInstructionLines(
      ctx.targetLangCode,
      ctx.targetLangName,
    ),
  ];

  switch (skillId) {
    case "translate":
      return [
        ...base,
        ...registerFidelityInstructionLines(),
        "Produce the primary translation fields for the classified content_type.",
        "paragraph: translation + sentences[] UTF-16 slices covering the original.",
        "sentence: translation + falseFriendsWarning (\"\" if none).",
        "phrase: idiomaticTranslation + literalTranslation + falseFriendsWarning.",
        "Do not invent other content types.",
      ].join("\n");
    case "breakdown":
      return [
        ...base,
        "Partition the source into contiguous UD-tagged spans with no gaps/overlaps.",
        "sentence parts include roleLabel; phrase parts omit roleLabel.",
        "segmentTranslations and gloss are TARGET-language learner strings.",
      ].join("\n");
    case "fixed_phrases":
      return [
        ...base,
        "Extract ONLY non-compositional idioms / phrasal verbs from the sentence.",
        "Return [] when none. Max ~6. sourceSpan must be an exact substring.",
      ].join("\n");
    case "phrase_meta":
      return [
        ...base,
        "Fill phrase teaching meta: register, emotionalTone, usageContext,",
        "plus tenseAndConjugation and prepositionsOrCases (\"\" when N/A).",
      ].join("\n");
    case "word_semantics":
      return [
        ...base,
        ...wordBranchFieldLanguageInstructionLines(),
        "Universal Grammar Contract v2 — semantics core only.",
        "Set grammarSchemaVersion=2, metadata (typology/script/pos), lemma, semantics,",
        "falseFriendsWarning. Do NOT fill morphology / examples / syn-ant lists here.",
        "Without parent sentence: explanationTarget=\"\"; use senseAlternativesByPos for polysemy.",
        "With parent sentence: contextual gloss + prose explanationTarget; senseAlternativesByPos=[].",
      ].join("\n");
    case "word_morphology":
      return [
        ...base,
        ...wordBranchFieldLanguageInstructionLines(),
        "Fill morphology only (parts / inflections / genderInfo / tone / rootSystem).",
        "Choose fields by SOURCE typology: AGGLUTINATIVE→parts; FUSIONAL→inflections;",
        "ISOLATING→tone; INTROFLEXIVE→rootSystem (parts must be null).",
        "Null unused morphology fields (never invent N/A placeholders).",
      ].join("\n");
    case "word_lexicon":
      return [
        ...base,
        ...wordBranchFieldLanguageInstructionLines(),
        "Fill lexicon expansions: pronunciation.ipa, synonyms, antonyms, examples,",
        "and SOURCE-language collocations. synonyms/antonyms stay in SOURCE.",
        "If a figurative example exists, put it last with isFigurative=true.",
      ].join("\n");
    default: {
      const _exhaustive: never = skillId;
      return String(_exhaustive);
    }
  }
}

export function buildSkillDynamicPreamble(
  skillId: TranslateSkillId,
  ctx: SkillPromptContext,
): string {
  const lines = [
    `Skill=${skillId}`,
    `content_type=${ctx.contentType}`,
    `source_lang=${ctx.sourceLang}`,
    `target=${ctx.targetLangCode}`,
  ];
  if (ctx.parentSentence && ctx.parentSentence.trim().length > 0) {
    lines.push("Parent sentence (context for word):", ctx.parentSentence.trim());
  }
  if (skillId === "translate") {
    lines.push(
      `Emit fields for content_type=${ctx.contentType} only.`,
      ...sharedLearnerLines(ctx),
    );
  }
  return lines.join("\n");
}

export function buildSkillResponseSchema(
  skillId: TranslateSkillId,
  contentType: TranslateContentType,
): Schema {
  switch (skillId) {
    case "translate":
      return buildTranslateSkillSchema(contentType);
    case "breakdown":
      return contentType === "phrase"
        ? {
            type: Type.OBJECT,
            properties: {
              breakdown: {
                type: Type.OBJECT,
                properties: {
                  parts: { type: Type.ARRAY, items: phrasePartSchema },
                },
                required: ["parts"],
              },
            },
            required: ["breakdown"],
          }
        : {
            type: Type.OBJECT,
            properties: {
              breakdown: {
                type: Type.OBJECT,
                properties: {
                  parts: { type: Type.ARRAY, items: sentencePartSchema },
                },
                required: ["parts"],
              },
            },
            required: ["breakdown"],
          };
    case "fixed_phrases":
      return {
        type: Type.OBJECT,
        properties: {
          fixedPhrases: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceSpan: { type: Type.STRING },
                meaningInTarget: { type: Type.STRING },
              },
              required: ["sourceSpan", "meaningInTarget"],
            },
          },
        },
        required: ["fixedPhrases"],
      };
    case "phrase_meta":
      return {
        type: Type.OBJECT,
        properties: {
          meta: {
            type: Type.OBJECT,
            properties: {
              register: { type: Type.STRING },
              emotionalTone: { type: Type.STRING },
              usageContext: { type: Type.STRING },
            },
            required: ["register", "emotionalTone", "usageContext"],
          },
          tenseAndConjugation: { type: Type.STRING },
          prepositionsOrCases: { type: Type.STRING },
        },
        required: ["meta", "tenseAndConjugation", "prepositionsOrCases"],
      };
    case "word_semantics":
      return buildWordSemanticsSchema();
    case "word_morphology":
      return buildWordMorphologySchema();
    case "word_lexicon":
      return buildWordLexiconSchema();
    default: {
      const _exhaustive: never = skillId;
      return { type: Type.OBJECT, properties: {}, required: [] };
    }
  }
}

function buildTranslateSkillSchema(contentType: TranslateContentType): Schema {
  if (contentType === "paragraph") {
    return buildParagraphResponseSchema();
  }
  if (contentType === "phrase") {
    return {
      type: Type.OBJECT,
      properties: {
        idiomaticTranslation: { type: Type.STRING },
        literalTranslation: { type: Type.STRING },
        falseFriendsWarning: { type: Type.STRING },
      },
      required: [
        "idiomaticTranslation",
        "literalTranslation",
        "falseFriendsWarning",
      ],
    };
  }
  /** sentence (and fallback) */
  return {
    type: Type.OBJECT,
    properties: {
      translation: { type: Type.STRING },
      falseFriendsWarning: { type: Type.STRING },
    },
    required: ["translation", "falseFriendsWarning"],
  };
}

function buildWordSemanticsSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      grammarSchemaVersion: { type: Type.INTEGER },
      metadata: {
        type: Type.OBJECT,
        properties: {
          typologyTag: {
            type: Type.STRING,
            format: "enum",
            enum: [...TYPOLOGY_TAGS],
          },
          scriptDirection: {
            type: Type.STRING,
            format: "enum",
            enum: ["ltr", "rtl"],
          },
          pos: udEnum,
        },
        required: ["typologyTag", "scriptDirection", "pos"],
      },
      lemma: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          isLemma: { type: Type.BOOLEAN },
        },
        required: ["term", "isLemma"],
      },
      semantics: {
        type: Type.OBJECT,
        properties: {
          directTranslation: { type: Type.STRING },
          explanationTarget: { type: Type.STRING },
          register: {
            type: Type.STRING,
            format: "enum",
            enum: [...REGISTER_LEVELS],
          },
          senseAlternativesByPos: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pos: udEnum,
                translation: { type: Type.STRING },
              },
              required: ["pos", "translation"],
            },
          },
          collocations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "May be empty; word_lexicon also fills collocations.",
          },
        },
        required: [
          "directTranslation",
          "explanationTarget",
          "register",
          "senseAlternativesByPos",
          "collocations",
        ],
      },
      falseFriendsWarning: { type: Type.STRING },
    },
    required: [
      "grammarSchemaVersion",
      "metadata",
      "lemma",
      "semantics",
      "falseFriendsWarning",
    ],
  };
}

function buildWordMorphologySchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      typologyTag: {
        type: Type.STRING,
        format: "enum",
        enum: [...TYPOLOGY_TAGS],
        description: "SOURCE typology used to choose morphology fields.",
      },
      morphology: {
        type: Type.OBJECT,
        properties: {
          parts: {
            type: Type.ARRAY,
            nullable: true,
            items: {
              type: Type.OBJECT,
              properties: {
                segment: { type: Type.STRING },
                type: {
                  type: Type.STRING,
                  format: "enum",
                  enum: [...MORPHEME_TYPES],
                },
                function: { type: Type.STRING },
              },
              required: ["segment", "type", "function"],
            },
          },
          inflections: {
            type: Type.ARRAY,
            nullable: true,
            items: {
              type: Type.OBJECT,
              properties: {
                form: { type: Type.STRING },
                label: { type: Type.STRING },
                isIrregular: { type: Type.BOOLEAN },
                aspect: {
                  type: Type.STRING,
                  nullable: true,
                  format: "enum",
                  enum: ["PERFECTIVE", "IMPERFECTIVE", "BIASPECTUAL"],
                },
                glossInTarget: { type: Type.STRING },
                grammarNoteSource: { type: Type.STRING },
              },
              required: ["form", "label", "isIrregular"],
            },
          },
          genderInfo: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              article: { type: Type.STRING },
              gender: {
                type: Type.STRING,
                format: "enum",
                enum: ["MASCULINE", "FEMININE", "NEUTER"],
              },
            },
            required: ["article", "gender"],
          },
          tone: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              mark: { type: Type.STRING },
              description: { type: Type.STRING },
            },
            required: ["mark", "description"],
          },
          rootSystem: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              root: { type: Type.STRING },
              pattern: { type: Type.STRING },
            },
            required: ["root", "pattern"],
          },
        },
        required: ["parts", "inflections", "genderInfo", "tone", "rootSystem"],
      },
    },
    required: ["typologyTag", "morphology"],
  };
}

function buildWordLexiconSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      pronunciation: {
        type: Type.OBJECT,
        properties: { ipa: { type: Type.STRING } },
        required: ["ipa"],
      },
      synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
      antonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
      collocations: { type: Type.ARRAY, items: { type: Type.STRING } },
      examples: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            source: { type: Type.STRING },
            target: { type: Type.STRING },
            isFigurative: { type: Type.BOOLEAN },
          },
          required: ["source", "target", "isFigurative"],
        },
      },
    },
    required: [
      "pronunciation",
      "synonyms",
      "antonyms",
      "collocations",
      "examples",
    ],
  };
}
