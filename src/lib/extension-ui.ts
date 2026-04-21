/** Canonical keys for extension side panel chrome (not learner content from Gemini). */

export const EXTENSION_UI_KEYS = [
  "pageTitle",
  "sectionSelection",
  "sectionTranslation",
  "sectionBreakdown",
  "sectionSentencePhrases",
  "sentencePhrasesSubhint",
  "sectionPhraseLiteral",
  "sectionPhraseContext",
  "sectionPhraseTense",
  "sectionPhrasePrep",
  "sectionWordForms",
  "sectionLemma",
  /** Introflexive root + pattern kartı */
  "sectionRootPattern",
  "analyzeSegmentTitle",
  "analyzePhraseTitle",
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
  "navBack",
  "navBackTitle",
  "historyEmpty",
  "historyLoading",
  "historyError",
  "historyViewAll",
  "historyViewAllTitle",
  "historyKindParagraph",
  "historyKindPhrase",
  "libraryBookmarkTrackTitle",
  "libraryBookmarkUntrackTitle",
  "extensionSettingsTitle",
  "extensionSettingsAccountHint",
  "extensionSettingsSourceLabel",
  "extensionSettingsTargetLabel",
  "extensionSettingsSourceAuto",
  "extensionSettingsAutoLibrary",
  "extensionSettingsVisitWeb",
  "extensionSettingsResync",
  "extensionSettingsResyncTitle",
  "extensionSettingsResyncing",
  "extensionSettingsOpenTitle",
  "extensionSettingsBackTitle",
  "extensionSettingsLoading",
  "extensionSettingsSyncError",
  "extensionSettingsVersionChecking",
  "extensionSettingsVersionLine",
  "extensionSettingsUpdateAvailable",
  "photoModeButtonTitle",
  "photoModePanelTitle",
  "photoModeInstruction",
  "photoModeCancelTitle",
  "photoModeCapturedHint",
  "photoModeLoadingHero",
  "photoModeNoTextError",
  "photoModeGenericError",
] as const;

export type ExtensionUiKey = (typeof EXTENSION_UI_KEYS)[number];

export type ExtensionUiLabels = Record<ExtensionUiKey, string>;

export const DEFAULT_EXTENSION_UI: ExtensionUiLabels = {
  pageTitle: "Learning note",
  sectionSelection: "Selection",
  sectionTranslation: "Translation",
  sectionBreakdown: "Breakdown",
  sectionSentencePhrases: "Phrases & collocations",
  sentencePhrasesSubhint:
    "Fixed expressions in this sentence — idioms, phrasal verbs, and tight collocations.",
  sectionPhraseLiteral: "Literal gloss",
  sectionPhraseContext: "Context",
  sectionPhraseTense: "Tense & conjugation",
  sectionPhrasePrep: "Prepositions & cases",
  sectionWordForms: "Forms",
  sectionLemma: "Lemma",
  sectionRootPattern: "Root & pattern",
  analyzeSegmentTitle: "Look up this segment",
  analyzePhraseTitle: "Look up this phrase",
  breakdownSubhint:
    "Point at highlighted segments for role, translation, and explanation.",
  sectionVariation: "Variation",
  sectionGrammar: "Grammar",
  sectionMeaning: "Meaning",
  sectionExamples: "Examples",
  sectionSynonyms: "Near-synonyms",
  sectionAntonyms: "Antonyms",
  sectionCollocations: "Collocations",
  sectionPronunciation: "Pronunciation",
  quickGlossTitle: "Translation",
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
  historyOpenTitle: "Your last 20 analyses (all types)",
  historyPanelTitle: "Translate History",
  historyBack: "Back to translation",
  historyBackTitle: "Return to the analysis view",
  navBack: "Back",
  navBackTitle: "Previous analysis",
  historyEmpty: "No analyses yet. Run a translation from the extension.",
  historyLoading: "Loading history…",
  historyError: "Could not load history.",
  historyViewAll: "View all",
  historyViewAllTitle: "Open your full library in a new tab",
  historyKindParagraph: "Paragraph",
  historyKindPhrase: "Phrase",
  libraryBookmarkTrackTitle: "Add to your study list",
  libraryBookmarkUntrackTitle: "Remove from your study list",
  extensionSettingsTitle: "Extension settings",
  extensionSettingsAccountHint:
    "You are signed in as this account for this browser session.",
  extensionSettingsSourceLabel: "Default source language",
  extensionSettingsTargetLabel: "Default target language",
  extensionSettingsSourceAuto: "Detect automatically",
  extensionSettingsAutoLibrary: "Add new words to the library automatically",
  extensionSettingsVisitWeb: "Web settings",
  extensionSettingsResync: "Resync extension",
  extensionSettingsResyncTitle:
    "Reload session, settings, and history from the server",
  extensionSettingsResyncing: "Syncing extension…",
  extensionSettingsOpenTitle: "Extension settings",
  extensionSettingsBackTitle: "Back to history",
  extensionSettingsLoading: "Loading…",
  extensionSettingsSyncError: "Could not sync settings.",
  extensionSettingsVersionChecking: "Checking latest version…",
  extensionSettingsVersionLine: "Installed v{installed} · Latest v{latest}",
  extensionSettingsUpdateAvailable:
    "A newer build is available. Download the .zip from Web settings and reinstall.",
  photoModeButtonTitle: "Translate from screenshot",
  photoModePanelTitle: "Photo translate",
  photoModeInstruction:
    "Drag a rectangle on the page to capture text from a screenshot. The selected area will be sent for AI analysis. Press Esc or close to cancel.",
  photoModeCancelTitle: "Exit photo mode",
  photoModeCapturedHint: "Analyzing screenshot…",
  photoModeLoadingHero: "Reading image",
  photoModeNoTextError:
    "No readable text found in the selected area. Try selecting a region that clearly contains text.",
  photoModeGenericError: "Photo translation failed. Please try again.",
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
