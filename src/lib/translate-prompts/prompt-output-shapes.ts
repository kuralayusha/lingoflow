import { ALLOWED_UD_TYPES } from "./ud-codes";

/** Header added to every stage prompt (the model receives English instructions). */
export const PROMPT_JSON_SHAPE_BANNER =
  "=== Exact JSON root object shape (TypeScript-like summary; must match response schema) ===";

const UD_UNION = ALLOWED_UD_TYPES.join(" | ");

/** Classification stage — single root object. */
export const CLASSIFY_JSON_SHAPE = `
type ContentType = "paragraph" | "sentence" | "word" | "phrase";

interface Root {
  isValid: boolean;
  source_lang: string;       // ISO 639-1, two lowercase letters
  content_type: ContentType;
  isPrivate: boolean;
}
`.trim();

/** One Gemini response: classification + nested analysis (only one filled). */
export const UNIFIED_TRANSLATE_ROOT_SHAPE = `
type ContentType = "paragraph" | "sentence" | "word" | "phrase";

interface Root {
  isValid: boolean;
  source_lang: string;
  content_type: ContentType;
  isPrivate: boolean;
  // If isValid is false: omit paragraph, sentence, phrase, word entirely.
  // If isValid is true: include exactly ONE nested object — key MUST match content_type:
  paragraph?: { translation: string; sentences: { text: string; startIndex: number; endIndex: number }[] };
  sentence?: { translation: string; falseFriendsWarning: string; breakdown: object; fixedPhrases: object[] };
  phrase?: { literalTranslation: string; idiomaticTranslation: string; meta: object; breakdown: object; falseFriendsWarning: string };
  word?: UniversalWord; // grammarSchemaVersion 2 — see GRAMMAR_CONTRACT_JSON_SHAPE
}
`.trim();

/** Word branch — Universal Grammar Contract (v2). */
export const GRAMMAR_CONTRACT_JSON_SHAPE = `
type UdType = ${UD_UNION};
type TypologyTag = "AGGLUTINATIVE" | "FUSIONAL" | "ISOLATING" | "INTROFLEXIVE";
type Register = "FORMAL" | "INFORMAL" | "SLANG" | "VULGAR";
type MorphemeKind = "ROOT" | "INFLECTIONAL" | "DERIVATIONAL";

// Field language: SOURCE = study language (source_lang). TARGET = learner UI language.
// lemma.term, inflections.form, collocations, synonyms/antonyms, examples.source = SOURCE.
// parts.function, glossInTarget, semantics.* learner strings, tone.description, examples.target = TARGET.
// inflections.label / grammarNoteSource = canonical grammar codes for UI localization, not natural-language prose.

interface UniversalWord {
  grammarSchemaVersion: 2;
  metadata: {
    typologyTag: TypologyTag;
    scriptDirection: "ltr" | "rtl";
    pos: UdType;
  };
  lemma: { term: string; isLemma: boolean };
  morphology: {
    parts: { segment: string; type: MorphemeKind; function: string }[] | null;
    inflections: { form: string; label: string; isIrregular: boolean; aspect: string | null; glossInTarget: string; grammarNoteSource: string }[] | null; // label examples: NOM_SG, ACC_SG, DAT_SG, PAST_PART
    genderInfo: { article: string; gender: "MASCULINE" | "FEMININE" | "NEUTER" } | null;
    tone: { mark: string; description: string } | null;
    rootSystem: { root: string; pattern: string } | null;
  };
  semantics: {
    directTranslation: string; // dominant gloss; no parent: polysemy fills senseAlternativesByPos
    explanationTarget: string;
    register: Register;
    // No parent: one row per distinct sense; ≥3 total glosses (direct + rows) when lemma is highly polysemous
    senseAlternativesByPos: { pos: UdType; translation: string }[];
    collocations: string[];
  };
  pronunciation: { ipa: string };
  synonyms: string[];
  antonyms: string[];
  examples: { source: string; target: string; isFigurative: boolean }[];
  falseFriendsWarning: string;
}

interface Root extends UniversalWord {}
`.trim();

/** Paragraph translation + sentence slices. */
export const PARAGRAPH_JSON_SHAPE = `
interface SentenceSlice {
  text: string;              // MUST === original.slice(startIndex, endIndex)
  startIndex: number;        // inclusive, UTF-16 code units (JavaScript string indices)
  endIndex: number;          // exclusive
}

interface Root {
  translation: string;       // full paragraph in target language; no dropped clauses; keep same referents (mess vs job)
  sentences: SentenceSlice[]; // ordered, non-overlapping, cover entire original
}
`.trim();

/** UD breakdown of a single sentence. */
export const SENTENCE_JSON_SHAPE = `
type UdType = ${UD_UNION};

interface BreakdownPart {
  udType: UdType;
  originalSpan: string;      // parts together must cover the full sentence with no gaps
  segmentTranslations: string[]; // at least one; target language; match source rudeness (no mild-only euphemisms for profane spans)
  gloss: string;             // non-empty; target language; grammar/register — not a substitute polite translation
  isEmphasis: boolean;
  roleLabel: string;         // may be "" if none
}

interface FixedPhraseInSentence {
  sourceSpan: string;        // exact substring from the source sentence
  meaningInTarget: string;   // idiom/collocation sense in target language; preserve vulgarity if source phrase is vulgar
}

interface Root {
  translation: string;  // full content + tone; do not omit "before…" tails or swap mess→job
  falseFriendsWarning: string;  // "" if none
  breakdown: {
    parts: BreakdownPart[];
  };
  fixedPhrases: FixedPhraseInSentence[];  // ONLY true idioms / non-literal phrasal verbs; [] if none — not plain grammar
}
`.trim();

/** Idiom / fixed expression. */
export const PHRASE_JSON_SHAPE = `
type UdType = ${UD_UNION};

interface BreakdownPart {
  udType: UdType;
  originalSpan: string;
  segmentTranslations: string[]; // match source taboo level per span
  gloss: string;                 // grammar/register note; not polite replacement for rude spans
  isEmphasis: boolean;
}

interface Root {
  literalTranslation: string;  // single coherent gloss; no repeated tokens like "X, X X"
  idiomaticTranslation: string; // one natural equivalent; no stuttering duplicates
  meta: {
    register: string;
    emotionalTone: string;
    usageContext: string;
  };
  breakdown: {
    parts: BreakdownPart[];
    tenseAndConjugation: string;  // "" if nothing to teach (invariable phrase)
    prepositionsOrCases: string;
  };
  falseFriendsWarning: string;  // "" if none
}
`.trim();

/** Dictionary / single word. */
export const DICTIONARY_JSON_SHAPE = `
type UdType = ${UD_UNION};

interface Inflection {
  form: string;               // SOURCE: natural surface including articles/clitics/helpers if needed for that pattern
  glossInTarget: string;      // TARGET only: dominant lexical gloss of that form row — no parentheses, no context-only senses
  grammarNoteSource: string; // canonical grammar code (NOM_SG, PAST_PART, PRES_3SG) or "" when none; not natural-language prose
}

interface ExamplePair {
  source: string;
  target: string;            // same register as source (including profanity)
  isFigurative: boolean;     // true only for the required final figurative/metaphorical example
}

interface SenseAlternativesSection {
  pos: UdType;               // part of speech for this bucket in SOURCE (same codes as udHeadCategory)
  glossesInTarget: string[]; // TARGET: each item one short gloss on its own UI line; see dictionary prompt ordering rules
}

interface Root {
  pronunciationRule: string;
  udHeadCategory: UdType;
  directTranslation: string;   // TARGET: one short lexical gloss (dictionary head line) — primary equivalent for this sense, not a full definition
  meaningExplanationTarget: string;  // TARGET: with parent sentence — teaching prose. With NO parent — "" (empty); use senseAlternativesByPos instead
  senseAlternativesByPos: SenseAlternativesSection[];  // NO parent: grouped alternate senses by POS. With parent: []
  isLemmaSurface: boolean;
  lemma: string;
  inflections: Inflection[];
  synonyms: string[];          // SOURCE: near-synonyms (close meanings), max 5
  antonyms: string[];
  examples: ExamplePair[];   // if the headword has a common figurative use, the final item MUST be that figurative use
  falseFriendsWarning: string;  // "" if none
}
`.trim();

/** Block to paste into the prompt body (banner + shape + blank line). */
export function appendJsonShapeBlock(shapeBody: string): string {
  return ["", PROMPT_JSON_SHAPE_BANNER, shapeBody, ""].join("\n");
}
