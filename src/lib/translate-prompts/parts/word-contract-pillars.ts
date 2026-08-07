/** Birleşik kelime dalı promptuna eklenen evrensel sözleşme ilkeleri (İngilizce). */
export const WORD_CONTRACT_PILLAR_LINES = [
  "=== CONTRACT PILLARS (word branch) ===",
  "LEMMA PURITY (critical): lemma.term MUST be the dictionary-entry citation form (e.g. ‘wrought’ → ‘work’, ‘houses’ → ‘house’). Wrong lemma invalidates the whole analysis.",
  "LEMMA INTEGRITY: lemma.term MUST be the absolute dictionary base form (e.g. English plural ‘houses’ → lemma ‘house’; participle ‘running’ → lemma ‘run’). Never return a partially inflected surface as the lemma.",
  "NO EMPTY SEGMENTS: morphology.parts MUST NOT include rows with empty `segment` strings. Every segment must be a visible/audible piece of the surface word.",
  "POS ACCURACY: metadata.pos MUST be a valid UD v2 coarse tag for the token in context. Grammatical particles and markers (e.g. Chinese 了 le, Japanese は wa / が ga) are PART (or the appropriate particle tag), never PUNCT.",
  "INFLECTION LABEL CODES: morphology.inflections[].label MUST be a stable uppercase grammar code (NOM_SG, ACC_SG, DAT_SG, ABL_SG, LOC_SG, GEN_SG, NOM_PL, PAST_PART, PRES_3SG, etc.), never source-language or target-language prose. The UI localizes these codes later.",
  "MORPHEME VS ROOT (INTROFLEXIVE): Do not linear-split the surface into morphology.parts; set morphology.parts to null and encode structure only in morphology.rootSystem (root + pattern).",
  "ATOMIC BREAKDOWN (AGGLUTINATIVE): morphology.parts must be atomic — one segment = one grammatical function. If a piece carries two meanings (e.g. plural + 2pl possessor), split into two consecutive segments with separate function lines. Concatenated segments must still equal the surface token.",
  "COMPLETENESS (FUSIONAL): For nouns/adjectives, morphology.inflections must cover the full relevant case × number paradigm for the SOURCE language when the lemma is declineable (not only four ‘basic’ cases without plural rows). For verbs, include principal parts / paradigm entries the language conventionally cites. Every row’s label MUST encode grammatical number where the language marks it (e.g. NOM_SG vs NOM_PL).",
  "INTROFLEXIVE DEPTH (INTROFLEXIVE): morphology.rootSystem.pattern MUST name the morphological template and briefly state its semantic force (e.g. causative, reciprocal, reflexive nuance) — not only bare root letters.",
] as const;
