/**
 * Library detail panel — same sections as the extension side panel
 * (close to the LearnerAnalysisJson / sidepanel.ts renderDone "word" flow).
 */
export type LibraryEntryDetail = {
  original: string;
  /** e.g. English → Turkish */
  badgeLabel: string;
  translation: string;
  meaning: string;
  grammar: string;
  synonyms: string[];
  antonyms: string[];
  collocations: string[];
  examples: { source: string; target: string }[];
  /** Shown below as "quick gloss" in word mode */
  inputType: "word";
  /** Pronunciation in the source language (IPA etc.); hidden when missing */
  sourcePronunciation?: string;
};

export const LIBRARY_ENTRY_DETAILS: Record<string, LibraryEntryDetail> = {
  Ephemeral: {
    original: "Ephemeral",
    badgeLabel: "English → Turkish",
    translation: "Vergänglich, flüchtig",
    meaning:
      "Lasting for a very short time; transient. Often used for beauty, fame, or digital content that disappears.",
    grammar:
      "Adjective; from Greek ephemeros (“lasting only a day”). Common in formal and literary registers.",
    synonyms: ["fleeting", "transient", "evanescent", "short-lived"],
    antonyms: ["permanent", "enduring", "lasting"],
    collocations: [
      "ephemeral nature",
      "ephemeral moment",
      "ephemeral beauty",
    ],
    sourcePronunciation: "/ɪˈfemərəl/",
    examples: [
      {
        source: "The joy was ephemeral but intense.",
        target: "Das Glück war flüchtig, aber intensiv.",
      },
      {
        source: "Social media stories are ephemeral by design.",
        target: "Social-Media-Storys sind absichtlich kurzlebig.",
      },
    ],
    inputType: "word",
  },
  Serendipity: {
    original: "Serendipity",
    badgeLabel: "English → Turkish",
    translation: "Glücklicher Zufall",
    meaning:
      "The occurrence of pleasant or beneficial things by chance, without looking for them.",
    grammar:
      "Noun; coined in the 18th century. Often used with verbs like find, discover, experience.",
    synonyms: ["chance", "happy accident", "fortune"],
    antonyms: ["misfortune", "bad luck"],
    collocations: [
      "a moment of serendipity",
      "pure serendipity",
      "serendipitous discovery",
    ],
    examples: [
      {
        source: "Meeting her there was pure serendipity.",
        target: "Ihn dort zu treffen war ein glücklicher Zufall.",
      },
    ],
    inputType: "word",
  },
  Luminous: {
    original: "Luminous",
    badgeLabel: "English → Turkish",
    translation: "Leuchtend, strahlend",
    meaning:
      "Emitting or reflecting light; bright; also used figuratively for clarity or intelligence.",
    grammar:
      "Adjective; from Latin luminosus. Compare: luminosity, illuminate.",
    synonyms: ["radiant", "bright", "glowing", "lustrous"],
    antonyms: ["dark", "dim", "opaque"],
    collocations: ["luminous sky", "luminous paint", "luminous prose"],
    examples: [
      {
        source: "The hall was filled with luminous panels.",
        target: "Salon parlak panellerle doluydu.",
      },
    ],
    inputType: "word",
  },
  Quintessential: {
    original: "Quintessential",
    badgeLabel: "English → Turkish",
    translation: "Inbegriff, Musterbeispiel",
    meaning:
      "Representing the most perfect or typical example of a quality or class.",
    grammar:
      "Adjective; from quintessence. Often followed by ‘of’ + noun phrase.",
    synonyms: ["archetypal", "definitive", "classic", "typical"],
    antonyms: ["atypical", "unusual"],
    collocations: [
      "quintessential example",
      "quintessential Paris café",
      "the quintessential leader",
    ],
    examples: [
      {
        source: "She is the quintessential modern learner.",
        target: "Das ist der Inbegriff des modernen Studenten.",
      },
    ],
    inputType: "word",
  },
};

export function getLibraryEntryDetail(word: string): LibraryEntryDetail | null {
  return LIBRARY_ENTRY_DETAILS[word] ?? null;
}
