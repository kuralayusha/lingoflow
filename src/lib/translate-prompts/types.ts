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
  /** Öğrenci için: vurgulanan öğe mi */
  isEmphasis?: boolean;
  /** UD dışı kısa rol etiketi (hedef dilde) */
  roleLabel?: string;
};

/** Cümle içi kalıp / deyim / phrasal verb / sıkı kolokasyon */
export type SentenceFixedPhrase = {
  /** Kaynak cümleden birebir alt dizgi */
  sourceSpan: string;
  /** Hedef dilde kısa anlam veya kullanım notu */
  meaningInTarget: string;
};

export type SentenceAnalysisPayload = {
  translation: string;
  falseFriendsWarning?: string;
  breakdown: {
    parts: SentenceBreakdownPart[];
  };
  /** Boş dizi olabilir; yoksa normalize ile [] */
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

/** Sözlük çekim satırı: kaynak yüzey (gerekirse artikel/ek ile) + hedef karşılık + kaynak dilde çekim notu */
export type DictionaryInflection = {
  /**
   * Kaynak dilde doğal yüzey: yalnızca tek kelime değil, dilde o yapı için gereken
   * artikel, yardımcı fiil, ek, kısa kolokasyon vb. burada birlikte.
   */
  form: string;
  /** Hedef dilde yalnızca `form` için en yaygın karşılık; parantez / bağlam yok */
  glossInTarget: string;
  /**
   * Canonical grammar code for UI localization (örn. NOM_SG, ACC_SG, PAST_PART);
   * UI parantez içinde hedef dile mapleyerek gösterir.
   */
  grammarNoteSource: string;
};

export type DictionaryExample = {
  source: string;
  target: string;
  isFigurative: boolean;
};

/** Bağlam yokken: kelimenin farklı sözcük türlerindeki / ek anlamlarındaki hedef dil karşılıkları (UI’da bölüm bölüm). */
export type DictionarySenseAlternativesSection = {
  pos: UdType;
  glossesInTarget: string[];
};

export type DictionaryAnalysisPayload = {
  pronunciationRule: string;
  udHeadCategory: UdType;
  /** Hedef dilde kısa ana karşılık (sözlük başlık satırı; doğrudan anlam) */
  directTranslation: string;
  /**
   * Üst cümle bağlamı varken: ton, kayıt, nüans (öğretici metin).
   * Bağlam yokken: boş string — ayrıntılar `senseAlternativesByPos` içindedir.
   */
  meaningExplanationTarget: string;
  /**
   * Bağlam yokken: `udHeadCategory` dışındaki sözcük türleri önce (VERB, NOUN, …),
   * ardından aynı türdeki ek anlamlar için son bölüm; bağlam varken `[]`.
   */
  senseAlternativesByPos: DictionarySenseAlternativesSection[];
  isLemmaSurface: boolean;
  lemma: string;
  /** Yüzey çekimliyse diğer çekimler; kök ise yaygın çekimler */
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
