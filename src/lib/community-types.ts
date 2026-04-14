export type LangMixEntry = { lang: string; percent: number };

export type CommunityFeaturedLeader = {
  userId: string;
  displayName: string;
  rankPoint: number;
};

export type CommunityWordOfDay = {
  source: "global" | "library";
  wordAnalysisId: string;
  term: string;
  ipa: string;
  gloss: string;
  meaningSnippet: string;
  sourceLang: string;
  targetLang: string;
  canAdd: boolean;
  /** Kelime `translate_user_tracked_words` üzerinde takipte mi */
  isTracking: boolean;
  /** Takip satırı id (PATCH batch / uzmanca işaretle için); takipte değilse null */
  trackedEntryId: string | null;
  /** Takip satırı durumu; takipte değilse null */
  trackStatus: "learning" | "mastered" | null;
};

/** translate_word_analyses (v0) view_count sıralaması; dil filtresi yok */
export type CommunityTrendingWord = {
  rank: number;
  wordAnalysisId: string;
  term: string;
  viewCount: number;
};
