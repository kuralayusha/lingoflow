import type { Schema } from "@google/generative-ai";
import { SchemaType } from "@google/generative-ai";

import type {
  MorphemeType,
  MorphologyPart,
  RegisterLevel,
  TypologyTag,
  UniversalWordContract,
  VerbAspectTag,
} from "./grammar-contract";
import { MORPHEME_TYPES, REGISTER_LEVELS, TYPOLOGY_TAGS } from "./grammar-contract";
import { ALLOWED_UD_TYPES, isUdType, type UdType } from "./ud-codes";

const udEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...ALLOWED_UD_TYPES],
};

const typologyEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...TYPOLOGY_TAGS],
};

const registerEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...REGISTER_LEVELS],
};

const morphemeTypeEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: [...MORPHEME_TYPES],
};

const genderEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: ["MASCULINE", "FEMININE", "NEUTER"],
};

const verbAspectEnum: Schema = {
  type: SchemaType.STRING,
  format: "enum",
  enum: ["PERFECTIVE", "IMPERFECTIVE", "BIASPECTUAL"],
  nullable: true,
  description:
    "Slavic-style verb lexical aspect on this paradigm row when applicable; null for nouns/adjectives or languages without this opposition.",
};

const examplePairSchema: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    source: {
      type: SchemaType.STRING,
      description: "SOURCE-language example sentence.",
    },
    target: {
      type: SchemaType.STRING,
      description: "TARGET-language translation for the learner.",
    },
  },
  required: ["source", "target"],
};

export function buildUniversalWordBranchSchema(): Schema {
  return {
    type: SchemaType.OBJECT,
    properties: {
      grammarSchemaVersion: {
        type: SchemaType.INTEGER,
        description: "Must be exactly 2",
      },
      metadata: {
        type: SchemaType.OBJECT,
        properties: {
          typologyTag: {
            ...typologyEnum,
            description:
              "Morphological typology of the SOURCE language for this analysis.",
          },
          scriptDirection: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ["ltr", "rtl"],
          },
          pos: {
            ...udEnum,
            description:
              "UD v2 coarse POS for the selected token in context only — valid enum above. Grammatical markers/particles are PART (etc.), never PUNCT.",
          },
        },
        required: ["typologyTag", "scriptDirection", "pos"],
      },
      lemma: {
        type: SchemaType.OBJECT,
        properties: {
          term: {
            type: SchemaType.STRING,
            description:
              "Absolute dictionary lemma (citation/base form) in SOURCE — never a partially inflected token.",
          },
          isLemma: {
            type: SchemaType.BOOLEAN,
            description: "True if selected surface equals lemma",
          },
        },
        required: ["term", "isLemma"],
      },
      morphology: {
        type: SchemaType.OBJECT,
        properties: {
          parts: {
            type: SchemaType.ARRAY,
            nullable: true,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                segment: {
                  type: SchemaType.STRING,
                  description: "SOURCE surface substring for this morpheme.",
                },
                type: morphemeTypeEnum,
                function: {
                  type: SchemaType.STRING,
                  description:
                    "TARGET language: learner-facing label for what this morpheme does (e.g. plural suffix), not SOURCE grammatical jargon.",
                },
              },
              required: ["segment", "type", "function"],
            },
            description:
              "AGGLUTINATIVE only: atomic morphemes — one grammatical function per segment; no empty segment strings; split fused affixes. INTROFLEXIVE: MUST be null (use rootSystem). Concatenated segments must equal the surface token. Null if not applicable.",
          },
          inflections: {
            type: SchemaType.ARRAY,
            nullable: true,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                form: { type: SchemaType.STRING },
                label: { type: SchemaType.STRING },
                isIrregular: { type: SchemaType.BOOLEAN },
                glossInTarget: {
                  type: SchemaType.STRING,
                  description:
                    "TARGET: dominant lexical gloss so the learner understands this inflected form.",
                },
                grammarNoteSource: {
                  type: SchemaType.STRING,
                  description:
                    "SOURCE-language metalanguage for the pattern (e.g. Genitive, Dativ as taught for that language).",
                },
                aspect: verbAspectEnum,
              },
              required: [
                "form",
                "label",
                "isIrregular",
                "glossInTarget",
                "grammarNoteSource",
                "aspect",
              ],
            },
            description:
              "FUSIONAL: full relevant paradigm (case × number for nouns/adjectives including plural rows where the language declines; principal parts / verb paradigm where applicable). Each label MUST encode number where marked (e.g. NOM_SG vs NOM_PL). Null if not applicable. Empty array only when truly invariable.",
          },
          genderInfo: {
            type: SchemaType.OBJECT,
            nullable: true,
            properties: {
              article: { type: SchemaType.STRING },
              gender: genderEnum,
            },
            required: ["article", "gender"],
            description:
              "Articles languages: required when applicable; null when not.",
          },
          tone: {
            type: SchemaType.OBJECT,
            nullable: true,
            properties: {
              mark: {
                type: SchemaType.STRING,
                description:
                  "Symbolic tone notation for the syllable — diacritic(s) / Unicode tone-marked characters (e.g. Vietnamese đì), NOT the bare base letter alone.",
              },
              description: {
                type: SchemaType.STRING,
                description:
                  "TARGET: short prose explaining this tone for the learner (UI language).",
              },
            },
            required: ["mark", "description"],
            description: "ISOLATING / tonal languages — null when not applicable.",
          },
          rootSystem: {
            type: SchemaType.OBJECT,
            nullable: true,
            properties: {
              root: { type: SchemaType.STRING },
              pattern: {
                type: SchemaType.STRING,
                description:
                  "Template (e.g. Arabic measure) plus short semantic gloss of the pattern: e.g. causative, reciprocal — not letters only.",
              },
            },
            required: ["root", "pattern"],
            description:
              "INTROFLEXIVE / Semitic-style root + pattern — null when not applicable.",
          },
        },
        required: ["parts", "inflections", "genderInfo", "tone", "rootSystem"],
      },
      semantics: {
        type: SchemaType.OBJECT,
        properties: {
          directTranslation: {
            type: SchemaType.STRING,
            description:
              "Dominant / dictionary-first TARGET gloss for the lemma (matches metadata.pos). No parent sentence: other major senses go in senseAlternativesByPos — do not rely on this field alone for polysemous lemmas.",
          },
          explanationTarget: {
            type: SchemaType.STRING,
            description:
              "With parent sentence: teaching prose. Without parent: empty string.",
          },
          register: registerEnum,
          senseAlternativesByPos: {
            type: SchemaType.ARRAY,
            description:
              "No parent sentence: REQUIRED vehicle for extra senses — homonymy, multi-domain readings (medical/legal/…), and same-POS polysemy. One array item = one distinct gloss line; repeat pos when meanings differ under the same POS. If ≥3 major senses exist lexicographically / in everyday use, emit enough rows so directTranslation + these rows yield ≥3 distinct TARGET glosses total. Empty [] only when truly single-sense.",
            items: {
              type: SchemaType.OBJECT,
              properties: {
                pos: udEnum,
                translation: {
                  type: SchemaType.STRING,
                  description:
                    "Single TARGET gloss for one sense (short phrase). Disambiguate domain/register inside this string when needed (parenthetical or qualifier). Must differ from other rows and from redundant duplication of directTranslation.",
                },
              },
              required: ["pos", "translation"],
            },
          },
          collocations: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description: "SOURCE-language multi-word collocations",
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
      pronunciation: {
        type: SchemaType.OBJECT,
        properties: {
          ipa: {
            type: SchemaType.STRING,
            description: "IPA or conventional slashes for SOURCE headword",
          },
        },
        required: ["ipa"],
      },
      synonyms: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.STRING,
          description: "SOURCE-language near-synonyms for vocabulary building.",
        },
      },
      antonyms: {
        type: SchemaType.ARRAY,
        items: {
          type: SchemaType.STRING,
          description: "SOURCE-language antonyms.",
        },
      },
      examples: {
        type: SchemaType.ARRAY,
        items: examplePairSchema,
      },
      falseFriendsWarning: {
        type: SchemaType.STRING,
        description:
          "TARGET-language warning when applicable (false friends between SOURCE and learner language).",
      },
    },
    required: [
      "grammarSchemaVersion",
      "metadata",
      "lemma",
      "morphology",
      "semantics",
      "pronunciation",
      "synonyms",
      "antonyms",
      "examples",
      "falseFriendsWarning",
    ],
  } satisfies Schema;
}

function toStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  return typeof v === "string" ? v : String(v);
}

function normalizeAspect(raw: unknown): VerbAspectTag | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toUpperCase();
  if (s === "PERFECTIVE" || s === "IMPERFECTIVE" || s === "BIASPECTUAL") {
    return s as VerbAspectTag;
  }
  return null;
}

function normalizeMorphologyPart(item: unknown): MorphologyPart {
  if (typeof item !== "object" || item === null) {
    return { segment: "", type: "ROOT", function: "" };
  }
  const x = item as Record<string, unknown>;
  const tRaw = String(x.type ?? "ROOT").toUpperCase();
  const type: MorphemeType =
    tRaw === "INFLECTIONAL" || tRaw === "DERIVATIONAL" || tRaw === "ROOT"
      ? (tRaw as MorphemeType)
      : "ROOT";
  return {
    segment: toStr(x.segment),
    type,
    function: toStr(x.function),
  };
}

function normalizeInflection(
  item: unknown,
): NonNullable<UniversalWordContract["morphology"]["inflections"]>[number] {
  if (typeof item !== "object" || item === null) {
    return {
      form: "",
      label: "",
      isIrregular: false,
      aspect: null,
      glossInTarget: "",
      grammarNoteSource: "",
    };
  }
  const x = item as Record<string, unknown>;
  return {
    form: toStr(x.form),
    label: toStr(x.label),
    isIrregular: Boolean(x.isIrregular),
    aspect: normalizeAspect(x.aspect),
    glossInTarget: toStr(x.glossInTarget),
    grammarNoteSource: toStr(x.grammarNoteSource),
  };
}

function normalizeSenseAlt(
  item: unknown,
): UniversalWordContract["semantics"]["senseAlternativesByPos"][number] {
  if (typeof item !== "object" || item === null) {
    return { pos: "X", translation: "" };
  }
  const x = item as Record<string, unknown>;
  const posRaw = String(x.pos ?? "X").toUpperCase().trim();
  const pos: UdType = isUdType(posRaw) ? posRaw : "X";
  return { pos, translation: toStr(x.translation) };
}

/** Coerce Gemini output to a consistent UniversalWordContract shape */
export function normalizeUniversalWordPayload(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const o = raw as Record<string, unknown>;

  const metaIn = o.metadata;
  const meta =
    typeof metaIn === "object" && metaIn !== null
      ? (metaIn as Record<string, unknown>)
      : {};
  const posRaw = String(meta.pos ?? "X").toUpperCase().trim();
  const pos: UdType = isUdType(posRaw) ? posRaw : "X";
  const ttRaw = String(meta.typologyTag ?? "FUSIONAL").toUpperCase();
  const typologyTag =
    TYPOLOGY_TAGS.includes(ttRaw as (typeof TYPOLOGY_TAGS)[number])
      ? (ttRaw as (typeof TYPOLOGY_TAGS)[number])
      : "FUSIONAL";
  const sd = String(meta.scriptDirection ?? "ltr").toLowerCase();
  const scriptDirection = sd === "rtl" ? "rtl" : "ltr";

  const lemmaIn = o.lemma;
  const lemmaObj =
    typeof lemmaIn === "object" && lemmaIn !== null
      ? (lemmaIn as Record<string, unknown>)
      : {};
  const morphIn = o.morphology;
  const morph =
    typeof morphIn === "object" && morphIn !== null
      ? (morphIn as Record<string, unknown>)
      : {};

  const partsRaw = morph.parts;
  let parts: MorphologyPart[] | null =
    partsRaw === null || partsRaw === undefined
      ? null
      : Array.isArray(partsRaw)
        ? partsRaw
            .map(normalizeMorphologyPart)
            .filter((p) => p.segment.trim().length > 0)
        : null;
  if (parts && parts.length === 0) parts = null;
  if (typologyTag === "INTROFLEXIVE") parts = null;

  const inflRaw = morph.inflections;
  const inflections: UniversalWordContract["morphology"]["inflections"] =
    inflRaw === null || inflRaw === undefined
      ? null
      : Array.isArray(inflRaw)
        ? inflRaw.map(normalizeInflection)
        : null;

  let genderInfo: UniversalWordContract["morphology"]["genderInfo"] = null;
  const gi = morph.genderInfo;
  if (typeof gi === "object" && gi !== null) {
    const g = gi as Record<string, unknown>;
    const gen = String(g.gender ?? "NEUTER").toUpperCase();
    const gender =
      gen === "MASCULINE" || gen === "FEMININE" || gen === "NEUTER"
        ? gen
        : "NEUTER";
    genderInfo = { article: toStr(g.article), gender };
  }

  let tone: UniversalWordContract["morphology"]["tone"] = null;
  const tn = morph.tone;
  if (typeof tn === "object" && tn !== null) {
    const t = tn as Record<string, unknown>;
    tone = { mark: toStr(t.mark), description: toStr(t.description) };
  }

  let rootSystem: UniversalWordContract["morphology"]["rootSystem"] = null;
  const rs = morph.rootSystem;
  if (typeof rs === "object" && rs !== null) {
    const r = rs as Record<string, unknown>;
    rootSystem = { root: toStr(r.root), pattern: toStr(r.pattern) };
  }

  const semIn = o.semantics;
  const sem =
    typeof semIn === "object" && semIn !== null
      ? (semIn as Record<string, unknown>)
      : {};
  const regRaw = String(sem.register ?? "INFORMAL").toUpperCase();
  const register = REGISTER_LEVELS.includes(
    regRaw as (typeof REGISTER_LEVELS)[number],
  )
    ? (regRaw as (typeof REGISTER_LEVELS)[number])
    : "INFORMAL";

  const senseAlternativesByPos = Array.isArray(sem.senseAlternativesByPos)
    ? sem.senseAlternativesByPos
        .map(normalizeSenseAlt)
        .filter((r) => r.translation.trim().length > 0)
    : [];

  const collocations = Array.isArray(sem.collocations)
    ? sem.collocations.filter((c): c is string => typeof c === "string")
    : [];

  const pronIn = o.pronunciation;
  const pron =
    typeof pronIn === "object" && pronIn !== null
      ? (pronIn as Record<string, unknown>)
      : {};

  const syn = Array.isArray(o.synonyms)
    ? o.synonyms.filter((x): x is string => typeof x === "string").slice(0, 5)
    : [];
  const ant = Array.isArray(o.antonyms)
    ? o.antonyms.filter((x): x is string => typeof x === "string").slice(0, 5)
    : [];
  const ex = Array.isArray(o.examples) ? o.examples : [];

  return {
    grammarSchemaVersion: 2 as const,
    metadata: {
      typologyTag,
      scriptDirection,
      pos,
    },
    lemma: {
      term: toStr(lemmaObj.term),
      isLemma: Boolean(lemmaObj.isLemma),
    },
    morphology: {
      parts,
      inflections,
      genderInfo,
      tone,
      rootSystem,
    },
    semantics: {
      directTranslation: toStr(sem.directTranslation),
      explanationTarget: toStr(sem.explanationTarget),
      register,
      senseAlternativesByPos,
      collocations,
    },
    pronunciation: {
      ipa: toStr(pron.ipa),
    },
    synonyms: syn,
    antonyms: ant,
    examples: ex
      .map((item) => {
        if (typeof item !== "object" || item === null) {
          return { source: "", target: "" };
        }
        const e = item as Record<string, unknown>;
        return { source: toStr(e.source), target: toStr(e.target) };
      })
      .slice(0, 6),
    falseFriendsWarning:
      o.falseFriendsWarning === null || o.falseFriendsWarning === undefined
        ? ""
        : toStr(o.falseFriendsWarning),
  };
}

export function isUniversalWordContract(
  parsed: unknown,
): parsed is UniversalWordContract {
  if (typeof parsed !== "object" || parsed === null) return false;
  const o = parsed as Record<string, unknown>;
  if (o.grammarSchemaVersion !== 2) return false;
  if (typeof o.metadata !== "object" || o.metadata === null) return false;
  const m = o.metadata as Record<string, unknown>;
  if (!TYPOLOGY_TAGS.includes(m.typologyTag as TypologyTag)) return false;
  if (m.scriptDirection !== "ltr" && m.scriptDirection !== "rtl") return false;
  if (typeof m.pos !== "string" || !isUdType(m.pos)) return false;

  if (typeof o.lemma !== "object" || o.lemma === null) return false;
  const le = o.lemma as Record<string, unknown>;
  if (typeof le.term !== "string") return false;
  if (typeof le.isLemma !== "boolean") return false;

  if (typeof o.morphology !== "object" || o.morphology === null) return false;
  const morph = o.morphology as Record<string, unknown>;
  if (
    morph.parts !== null &&
    morph.parts !== undefined &&
    !Array.isArray(morph.parts)
  )
    return false;
  if (
    morph.inflections !== null &&
    morph.inflections !== undefined &&
    !Array.isArray(morph.inflections)
  )
    return false;

  if (typeof o.semantics !== "object" || o.semantics === null) return false;
  const s = o.semantics as Record<string, unknown>;
  if (typeof s.directTranslation !== "string") return false;
  if (typeof s.explanationTarget !== "string") return false;
  if (!REGISTER_LEVELS.includes(s.register as RegisterLevel)) return false;
  if (!Array.isArray(s.senseAlternativesByPos)) return false;
  if (!Array.isArray(s.collocations)) return false;

  if (typeof o.pronunciation !== "object" || o.pronunciation === null)
    return false;
  const p = o.pronunciation as Record<string, unknown>;
  if (typeof p.ipa !== "string") return false;

  if (!Array.isArray(o.synonyms)) return false;
  if (!Array.isArray(o.antonyms)) return false;
  if (!Array.isArray(o.examples)) return false;
  if (typeof o.falseFriendsWarning !== "string") return false;

  return true;
}
