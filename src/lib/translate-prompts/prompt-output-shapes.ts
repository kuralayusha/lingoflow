import { ALLOWED_UD_TYPES } from "./ud-codes";

/** Tüm aşama promptlarına eklenen üst başlık (model İngilizce talimat alıyor). */
export const PROMPT_JSON_SHAPE_BANNER =
  "=== Exact JSON root object shape (TypeScript-like summary; must match response schema) ===";

const UD_UNION = ALLOWED_UD_TYPES.join(" | ");

/** Sınıflandırma aşaması — tek kök nesne. */
export const CLASSIFY_JSON_SHAPE = `
type ContentType = "paragraph" | "sentence" | "word" | "phrase";

interface Root {
  isValid: boolean;
  source_lang: string;       // ISO 639-1, two lowercase letters
  content_type: ContentType;
  isPrivate: boolean;
}
`.trim();

/** Paragraf çevirisi + cümle dilimleri. */
export const PARAGRAPH_JSON_SHAPE = `
interface SentenceSlice {
  text: string;              // MUST === original.slice(startIndex, endIndex)
  startIndex: number;        // inclusive, UTF-16 code units (JavaScript string indices)
  endIndex: number;          // exclusive
}

interface Root {
  translation: string;       // full paragraph in target language
  sentences: SentenceSlice[]; // ordered, non-overlapping, cover entire original
}
`.trim();

/** Tek cümle UD breakdown. */
export const SENTENCE_JSON_SHAPE = `
type UdType = ${UD_UNION};

interface BreakdownPart {
  udType: UdType;
  originalSpan: string;      // parts together must cover the full sentence with no gaps
  segmentTranslations: string[]; // at least one; target language
  gloss: string;             // non-empty; target language
  isEmphasis: boolean;
  roleLabel: string;         // may be "" if none
}

interface FixedPhraseInSentence {
  sourceSpan: string;        // exact substring from the source sentence
  meaningInTarget: string;   // idiom/collocation sense in target language
}

interface Root {
  translation: string;
  falseFriendsWarning: string;  // "" if none
  breakdown: {
    parts: BreakdownPart[];
  };
  fixedPhrases: FixedPhraseInSentence[];  // ONLY true idioms / non-literal phrasal verbs; [] if none — not plain grammar
}
`.trim();

/** Deyim / kalıp ifade. */
export const PHRASE_JSON_SHAPE = `
type UdType = ${UD_UNION};

interface BreakdownPart {
  udType: UdType;
  originalSpan: string;
  segmentTranslations: string[];
  gloss: string;
  isEmphasis: boolean;
}

interface Root {
  literalTranslation: string;
  idiomaticTranslation: string;
  meta: {
    register: string;
    emotionalTone: string;
    usageContext: string;
  };
  breakdown: {
    parts: BreakdownPart[];
    tenseAndConjugation: string;
    prepositionsOrCases: string;
  };
  falseFriendsWarning: string;  // "" if none
}
`.trim();

/** Sözlük / tek kelime. */
export const DICTIONARY_JSON_SHAPE = `
type UdType = ${UD_UNION};

interface Inflection {
  form: string;
  meaningInTarget: string;
}

interface ExamplePair {
  source: string;
  target: string;
}

interface Root {
  pronunciationRule: string;
  udHeadCategory: UdType;
  directTranslation: string;
  meaningExplanationTarget: string;
  isLemmaSurface: boolean;
  lemma: string;
  inflections: Inflection[];
  synonyms: string[];
  antonyms: string[];
  examples: ExamplePair[];
  falseFriendsWarning: string;  // "" if none
}
`.trim();

/** Prompt gövdesine yapıştırılacak tek blok (banner + şekil + boş satır). */
export function appendJsonShapeBlock(shapeBody: string): string {
  return ["", PROMPT_JSON_SHAPE_BANNER, shapeBody, ""].join("\n");
}
