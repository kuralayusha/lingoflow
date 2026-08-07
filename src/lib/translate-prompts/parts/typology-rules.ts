import type { ClassifyPromptInput } from "../classify";

function head2(code: string): string {
  return code.trim().toLowerCase().slice(0, 2);
}

/** Önbelleğe uygun sabit tipoloji kuralları (istek başına değişmez metin). */
export function buildTypologyRulesStaticLines(): string[] {
  return [
    "=== TYPOLOGY-SPECIFIC WORD RULES ===",
    "Apply rules according to the language you commit to in source_lang (after script-based detection).",
    "",
    "AGGLUTINATIVE (e.g. Turkish tr, Finnish fi, Hungarian hu): use morphology.parts with ROOT | INFLECTIONAL | DERIVATIONAL. Each segment must be ATOMIC — one grammatical meaning per segment; if an affix bundles two functions (e.g. plural + possessor), split into two segments with distinct `function` strings. Concatenated segments MUST reconstruct the surface token exactly.",
    "FUSIONAL (e.g. English en, German de, Russian ru): use morphology.inflections with canonical machine-readable labels that encode BOTH category and NUMBER where the language marks it (e.g. NOM_SG, ACC_SG, DAT_SG, ABL_SG, GEN_PL — not natural-language labels like 'Yalın Hali'). For nouns/adjectives you MUST output the full relevant declension paradigm for that lemma (singular AND plural rows for each case/distinction the language uses). For verbs you MUST supply principal parts / conventional citation stems as appropriate for that language. Mark isIrregular when suppletion or irregular paradigm. For Russian and similar languages, set morphology.inflections[].aspect on verb-related rows (PERFECTIVE | IMPERFECTIVE | BIASPECTUAL); null on noun/adjective rows.",
    "Languages with gendered articles (de, fr, es, it, …): when relevant for the lemma, fill morphology.genderInfo with article + gender; otherwise null.",
    "ISOLATING / tonal (e.g. zh, vi): set morphology.inflections to null except when a closed-class particle row is genuinely needed; use morphology.tone when tones distinguish lexical meanings or grammar.",
    "ISOLATING tone.mark: store the SYMBOLIC tone marking used by that language — diacritic(s) on the syllable or full Unicode characters that include the tone (e.g. Vietnamese đì, đí). Do NOT put only the bare vowel/consonant letter without its tone marks.",
    "INTROFLEXIVE / root-pattern (e.g. Arabic ar, Hebrew he): morphology.parts MUST be null — never a linear morpheme list for non-concatenative templates. Fill morphology.rootSystem when analyzing Semitic-style roots; rootSystem.pattern MUST explain the semantic template (causative, reciprocal, intensive, etc.), not only bare consonant templates; otherwise null.",
    "",
  ];
}

/** Tercih edilen kaynak dile göre ekstra ipuçları — dinamik blokta kullanılır. */
export function buildTypologyFocusedHintsLines(
  input: Pick<ClassifyPromptInput, "preferredSourceLang">,
): string[] {
  const pref = head2(input.preferredSourceLang ?? "");

  const extra: Record<string, string[]> = {
    tr: [
      "SOURCE tr (Turkish): classify typologyTag AGGLUTINATIVE; morphology.parts mandatory with vowel-harmony-aware segments where relevant; split compound suffix chains atomically.",
    ],
    de: [
      "SOURCE de (German): noun/adjective determiners — genderInfo mandatory when citation includes gender/article contrasts relevant to the lemma; inflections must include plural case forms where declension applies, not only singular.",
    ],
    fr: [
      "SOURCE fr (French): genderInfo when definite/indefinite article correlates with lemma gender in dictionary-style citation.",
    ],
    ru: [
      "SOURCE ru (Russian): verbs — every finite/infinitive/participle paradigm row in morphology.inflections MUST set aspect (PERFECTIVE | IMPERFECTIVE | BIASPECTUAL) where applicable; lemmas are imperfective/perfective pair entries as dictionary convention dictates.",
    ],
    zh: [
      "SOURCE zh (Chinese): typologyTag ISOLATING; tones in morphology.tone when applicable; tone.mark uses tone-marked syllable/diacritics (pinyin with tone marks), not toneless letters alone. Grammatical particles (e.g. 了 le) — UD PART (or appropriate token tag), never PUNCT.",
    ],
    ja: [
      "SOURCE ja (Japanese): particles such as は / が / を / に are PART (or language-appropriate coarse tag), never PUNCT; morphology.parts null unless analyzing clear agglutinative morphology.",
    ],
    vi: [
      "SOURCE vi (Vietnamese): tone marks on syllables — morphology.tone.mark shows the actual marked syllable or diacritic combination (e.g. grave/acute), not an isolated base vowel.",
    ],
    ar: [
      "SOURCE ar (Arabic): typologyTag INTROFLEXIVE when analyzing root-pattern; populate rootSystem with semantic pattern gloss.",
    ],
    he: [
      "SOURCE he (Hebrew): typologyTag INTROFLEXIVE when analyzing root-pattern; populate rootSystem with semantic pattern gloss.",
    ],
  };

  if (pref.length >= 2 && extra[pref]) {
    return [`Focused hints for preferred source candidate "${pref}":`, ...extra[pref], ""];
  }

  return [];
}

/** Log şablonu — odak başlığında `{preferredSourceLang}` placeholder. */
export function buildTypologyFocusedHintsLinesTemplate(
  input: Pick<ClassifyPromptInput, "preferredSourceLang">,
): string[] {
  return buildTypologyFocusedHintsLines(input).map((line) =>
    line.startsWith("Focused hints for preferred source candidate ")
      ? 'Focused hints for preferred source candidate "{preferredSourceLang}":'
      : line,
  );
}

/**
 * Kaynak dil ipucuna göre tipoloji kuralları — model yine de gerçek `source_lang` ile tutarlı olmalı.
 * Tek çağrıda classify ile aynı anda üretildiği için, kullanıcı tercihi + sıralama ile daraltılmış kurallar eklenir.
 */
export function buildTypologyRulesLines(
  input: Pick<ClassifyPromptInput, "preferredSourceLang">,
): string[] {
  return [...buildTypologyRulesStaticLines(), ...buildTypologyFocusedHintsLines(input)];
}

/** Log için — {@link buildTypologyRulesLines} ile aynı içerik; odak başlığında `{preferredSourceLang}`. */
export function buildTypologyRulesLinesTemplate(
  input: Pick<ClassifyPromptInput, "preferredSourceLang">,
): string[] {
  return buildTypologyRulesLines(input).map((line) =>
    line.startsWith("Focused hints for preferred source candidate ")
      ? 'Focused hints for preferred source candidate "{preferredSourceLang}":'
      : line,
  );
}
