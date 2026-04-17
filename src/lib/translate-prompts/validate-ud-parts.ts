import { isUdType } from "./ud-codes";
import {
  normalizePhraseTranslationField,
  normalizeTenseConjugationDisplay,
} from "./phrase";
import type {
  PhraseAnalysisPayload,
  SentenceAnalysisPayload,
} from "./types";

export function clampUdPartsSentence(p: SentenceAnalysisPayload): SentenceAnalysisPayload {
  const parts = p.breakdown.parts.map((x) => ({
    ...x,
    udType: isUdType(x.udType) ? x.udType : "X",
  }));
  const fixedPhrases = (p.fixedPhrases ?? []).map((x) => ({
    sourceSpan: String(x.sourceSpan ?? ""),
    meaningInTarget: String(x.meaningInTarget ?? ""),
  }));
  return { ...p, breakdown: { parts }, fixedPhrases };
}

export function clampUdPartsPhrase(p: PhraseAnalysisPayload): PhraseAnalysisPayload {
  const parts = p.breakdown.parts.map((x) => ({
    ...x,
    udType: isUdType(x.udType) ? x.udType : "X",
  }));
  const tense = normalizeTenseConjugationDisplay(
    String(p.breakdown.tenseAndConjugation ?? ""),
  );
  return {
    ...p,
    literalTranslation: normalizePhraseTranslationField(
      String(p.literalTranslation ?? ""),
    ),
    idiomaticTranslation: normalizePhraseTranslationField(
      String(p.idiomaticTranslation ?? ""),
    ),
    breakdown: { ...p.breakdown, parts, tenseAndConjugation: tense },
  };
}
