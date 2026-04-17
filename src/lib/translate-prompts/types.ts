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

/** Sözlük çekim satırı: kaynak yüzey + hedef çeviri ve parantez içinde hedef dilde kısa dilbilgisi etiketi */
export type DictionaryInflection = {
  /** Kaynak dilde o çekime ait yüzey biçimi */
  form: string;
  /** Hedef dilde çeviri + boşluk + parantez içinde kısa etiket (ör. `başladı (geçmiş zaman)`) */
  meaningInTarget: string;
};

export type DictionaryExample = {
  source: string;
  target: string;
};

export type DictionaryAnalysisPayload = {
  pronunciationRule: string;
  udHeadCategory: UdType;
  /** Hedef dilde kısa ana karşılık (sözlük başlık satırı; doğrudan anlam) */
  directTranslation: string;
  /** Ton, kayıt, nüans, kullanım — uzun “ikinci çeviri” veya directTranslation tekrarı değil */
  meaningExplanationTarget: string;
  isLemmaSurface: boolean;
  lemma: string;
  /** Yüzey çekimliyse diğer çekimler; kök ise yaygın çekimler */
  inflections: DictionaryInflection[];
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
      data: DictionaryAnalysisPayload;
      fromCache: boolean;
    };
