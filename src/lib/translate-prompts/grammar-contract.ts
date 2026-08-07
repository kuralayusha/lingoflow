import type { UdType } from "./ud-codes";

export const TYPOLOGY_TAGS = [
  "AGGLUTINATIVE",
  "FUSIONAL",
  "ISOLATING",
  "INTROFLEXIVE",
] as const;

export type TypologyTag = (typeof TYPOLOGY_TAGS)[number];

export const REGISTER_LEVELS = [
  "FORMAL",
  "INFORMAL",
  "SLANG",
  "VULGAR",
] as const;

export type RegisterLevel = (typeof REGISTER_LEVELS)[number];

export const MORPHEME_TYPES = [
  "ROOT",
  "INFLECTIONAL",
  "DERIVATIONAL",
] as const;

export type MorphemeType = (typeof MORPHEME_TYPES)[number];

export type WordMetadata = {
  typologyTag: TypologyTag;
  scriptDirection: "ltr" | "rtl";
  pos: UdType;
};

export type LemmaBlock = {
  term: string;
  isLemma: boolean;
};

export type MorphologyPart = {
  segment: string;
  /** Surface segment type; invalid values coerce to ROOT in normalization */
  type: MorphemeType;
  function: string;
};

/** Slavic-style lexical/rendered aspect on a paradigm row; null when N/A */
export type VerbAspectTag =
  | "PERFECTIVE"
  | "IMPERFECTIVE"
  | "BIASPECTUAL";

export type MorphologyInflection = {
  form: string;
  /** UD-oriented label e.g. PAST, GEN_SG, NOM_PL */
  label: string;
  isIrregular: boolean;
  /** PERFECTIVE / IMPERFECTIVE / BIASPECTUAL for verb-related rows when the language marks aspect (e.g. ru); otherwise null */
  aspect?: VerbAspectTag | null;
  /** Dominant gloss in TARGET for this form (optional UI) */
  glossInTarget?: string;
  /** Legacy/free-text fallback; new rows should use canonical `label` codes for UI localization. */
  grammarNoteSource?: string;
};

export type GenderInfo = {
  article: string;
  gender: "MASCULINE" | "FEMININE" | "NEUTER";
};

export type ToneInfo = {
  mark: string;
  description: string;
};

export type RootSystem = {
  root: string;
  pattern: string;
};

export type MorphologyBlock = {
  parts: MorphologyPart[] | null;
  inflections: MorphologyInflection[] | null;
  genderInfo: GenderInfo | null;
  tone: ToneInfo | null;
  rootSystem: RootSystem | null;
};

export type SenseAlternativeByPos = {
  pos: UdType;
  translation: string;
};

export type SemanticsBlock = {
  directTranslation: string;
  /** Teaching prose when parent sentence exists; else \"\" */
  explanationTarget: string;
  register: RegisterLevel;
  senseAlternativesByPos: SenseAlternativeByPos[];
  collocations: string[];
};

export type PronunciationBlock = {
  ipa: string;
};

/** v2 grammar contract nested under unified `word` key */
export type UniversalWordContract = {
  grammarSchemaVersion: 2;
  metadata: WordMetadata;
  lemma: LemmaBlock;
  morphology: MorphologyBlock;
  semantics: SemanticsBlock;
  pronunciation: PronunciationBlock;
  synonyms: string[];
  antonyms: string[];
  examples: { source: string; target: string; isFigurative: boolean }[];
  falseFriendsWarning: string;
};
