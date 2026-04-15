/** Canonical keys for extension side panel chrome (not learner content from Gemini). */

export const EXTENSION_UI_KEYS = [
  "pageTitle",
  "sectionSelection",
  "sectionTranslation",
  "sectionBreakdown",
  "breakdownSubhint",
  "sectionVariation",
  "sectionGrammar",
  "sectionMeaning",
  "sectionExamples",
  "sectionSynonyms",
  "sectionAntonyms",
  "sectionCollocations",
  "sectionPronunciation",
  "quickGlossTitle",
  "loadingStatus",
  "badgeTitle",
  "inputTypeWord",
  "inputTypeSentence",
  "inputTypeMultiple",
  "idleHintBefore",
  "idleHintStrong",
  "idleHintMiddle",
  "idleHintAfterKbd",
  "idleLoggedOutHint",
  "refreshAnalyze",
  "refreshAnalyzeTitle",
  "refreshAuth",
  "refreshAuthTitle",
  "historyOpenTitle",
  "historyPanelTitle",
  "historyBack",
  "historyBackTitle",
  "historyEmpty",
  "historyLoading",
  "historyError",
  "historyViewAll",
  "historyViewAllTitle",
] as const;

export type ExtensionUiKey = (typeof EXTENSION_UI_KEYS)[number];

export type ExtensionUiLabels = Record<ExtensionUiKey, string>;

export const DEFAULT_EXTENSION_UI: ExtensionUiLabels = {
  pageTitle: "Learning note",
  sectionSelection: "Selection",
  sectionTranslation: "Translation",
  sectionBreakdown: "Breakdown",
  breakdownSubhint:
    "Point at highlighted segments for role, translation, and explanation.",
  sectionVariation: "Variation",
  sectionGrammar: "Grammar",
  sectionMeaning: "Meaning",
  sectionExamples: "Examples",
  sectionSynonyms: "Synonyms",
  sectionAntonyms: "Antonyms",
  sectionCollocations: "Collocations",
  sectionPronunciation: "Pronunciation",
  quickGlossTitle: "Quick gloss",
  loadingStatus: "Analyzing…",
  badgeTitle: "Detected source language → learner language",
  inputTypeWord: "word",
  inputTypeSentence: "sentence",
  inputTypeMultiple: "multiple",
  idleHintBefore: "Select text on a page, then click ",
  idleHintStrong: "Analyze",
  idleHintMiddle: " or press ",
  idleHintAfterKbd: ".",
  idleLoggedOutHint:
    "Sign in to the Translate web app in this browser to use the extension. Analysis stays disabled until you are logged in.",
  refreshAnalyze: "Refresh analysis",
  refreshAnalyzeTitle: "Run a new AI analysis and save as a premium version",
  refreshAuth: "Refresh session",
  refreshAuthTitle: "Re-check your login status",
  historyOpenTitle: "Words you saved to your library (last 10)",
  historyPanelTitle: "Translate History",
  historyBack: "Back to translation",
  historyBackTitle: "Return to the analysis view",
  historyEmpty: "No saved words yet. Add words from the web app.",
  historyLoading: "Loading your library…",
  historyError: "Could not load saved words.",
  historyViewAll: "View all",
  historyViewAllTitle: "Open your full library in a new tab",
};

/**
 * Merge DB jsonb overrides into English defaults. Unknown keys ignored; missing keys use defaults.
 */
export function mergeExtensionUi(overrides: unknown): ExtensionUiLabels {
  const out: ExtensionUiLabels = { ...DEFAULT_EXTENSION_UI };
  if (typeof overrides !== "object" || overrides === null) return out;
  const o = overrides as Record<string, unknown>;
  for (const key of EXTENSION_UI_KEYS) {
    const v = o[key];
    if (typeof v === "string" && v.length > 0) {
      out[key] = v;
    }
  }
  return out;
}

/** Accept API/JSON objects with only known keys (snake_case not used). */
export function parseExtensionUiFromJson(value: unknown): ExtensionUiLabels {
  return mergeExtensionUi(value);
}
