import type { UniversalWordContract } from "./grammar-contract";
import type { UdType } from "./ud-codes";

export type TranslateContentType = "paragraph" | "sentence" | "word" | "phrase";

export type ClassifyResult = {
  isValid: boolean;
  source_lang: string;
  content_type: TranslateContentType;
  isPrivate: boolean;
};

export type ParagraphSentenceSlice = {
  text: string;
  startIndex: number;
  endIndex: number;
};

export type ParagraphAnalysisPayload = {
  translation: string;
  sentences: ParagraphSentenceSlice[];
};

export type SentenceBreakdownPart = {
  udType: UdType;
  originalSpan: string;
  segmentTranslations: string[];
  gloss: string;
  /** For the learner: whether the item is highlighted */
  isEmphasis?: boolean;
  /** Short non-UD role label (in the target language) */
  roleLabel?: string;
};

/** Pattern / idiom / phrasal verb / tight collocation inside a sentence */
export type SentenceFixedPhrase = {
  /** Exact substring of the source sentence */
  sourceSpan: string;
  /** Short meaning or usage note in the target language */
  meaningInTarget: string;
};

export type SentenceAnalysisPayload = {
  translation: string;
  falseFriendsWarning?: string;
  breakdown: {
    parts: SentenceBreakdownPart[];
  };
  /** May be an empty array; normalized to [] if missing */
  fixedPhrases?: SentenceFixedPhrase[];
};

export type PhraseBreakdownPart = {
  udType: UdType;
  originalSpan: string;
  segmentTranslations: string[];
  gloss: string;
  isEmphasis?: boolean;
};

export type PhraseAnalysisPayload = {
  literalTranslation: string;
  idiomaticTranslation: string;
  meta: {
    register: string;
    emotionalTone: string;
    usageContext: string;
  };
  breakdown: {
    parts: PhraseBreakdownPart[];
    tenseAndConjugation: string;
    prepositionsOrCases: string;
  };
  falseFriendsWarning?: string;
};

/** Dictionary inflection row: source surface (with article/affix) + target gloss + grammar note */
export type DictionaryInflection = {
  /**
   * Natural surface in the source language: not just the word, but also the article,
   * auxiliary, affix or short collocation the construction needs.
   */
  form: string;
  /** Most common target equivalent of `form` only; no parentheses / context */
  glossInTarget: string;
  /**
   * Canonical grammar code for UI localization (e.g. NOM_SG, ACC_SG, PAST_PART);
   * the UI maps it to the target language inside parentheses.
   */
  grammarNoteSource: string;
};

export type DictionaryExample = {
  source: string;
  target: string;
  isFigurative: boolean;
};

/** Without context: target equivalents across parts of speech / extra senses (sectioned in the UI). */
export type DictionarySenseAlternativesSection = {
  pos: UdType;
  glossesInTarget: string[];
};

export type DictionaryAnalysisPayload = {
  pronunciationRule: string;
  udHeadCategory: UdType;
  /** Short main equivalent in the target language (dictionary headline) */
  directTranslation: string;
  /**
   * With parent sentence context: tone, register, nuance (teaching text).
   * Without context: empty string — details are in `senseAlternativesByPos`.
   */
  meaningExplanationTarget: string;
  /**
   * Without context: parts of speech other than `udHeadCategory` first (VERB, NOUN, …),
   * then extra senses of the same one; `[]` with context.
   */
  senseAlternativesByPos: DictionarySenseAlternativesSection[];
  isLemmaSurface: boolean;
  lemma: string;
  /** Other forms if the surface is inflected; common forms if it is the lemma */
  inflections: DictionaryInflection[];
  /** SOURCE: words/phrases close in meaning to the headword (near-synonyms; JSON field name stays `synonyms`) */
  synonyms: string[];
  antonyms: string[];
  examples: DictionaryExample[];
  falseFriendsWarning?: string;
};

export type TranslateApiResponse =
  | {
      ok: true;
      kind: "paragraph";
      recordId: string;
      sourceLang: string;
      targetLang: string;
      isPrivate: boolean;
      data: ParagraphAnalysisPayload;
      fromCache: boolean;
    }
  | {
      ok: true;
      kind: "sentence";
      recordId: string;
      sourceLang: string;
      targetLang: string;
      isPrivate: boolean;
      data: SentenceAnalysisPayload;
      fromCache: boolean;
    }
  | {
      ok: true;
      kind: "phrase";
      recordId: string;
      sourceLang: string;
      targetLang: string;
      isPrivate: boolean;
      data: PhraseAnalysisPayload;
      fromCache: boolean;
    }
  | {
      ok: true;
      kind: "word";
      recordId: string;
      sourceLang: string;
      targetLang: string;
      isPrivate: boolean;
      data: UniversalWordContract;
      fromCache: boolean;
    };
