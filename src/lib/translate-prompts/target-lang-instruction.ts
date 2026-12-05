/**
 * Even though the system/prompt language is English, learner output must be in the target language.
 * This block is added to all translation/dictionary/idiom prompts.
 */
export function strictTargetLanguageInstructionLines(
  targetLang: string,
  targetLangName: string,
): string[] {
  const tl = targetLang.trim().toLowerCase().slice(0, 8);
  const name = targetLangName.trim() || tl;
  return [
    "",
    `CRITICAL — learner output language: ${name} (ISO 639-1: ${tl}).`,
    `Every explanation, gloss, translation line, warning, meta note, dictionary inflection \`glossInTarget\`, per-span segment translation, and fixed-phrase gloss meant for the learner MUST be written ONLY in ${name}. Inflection labels/notes are machine-readable grammar codes, not natural-language prose.`,
    tl === "en"
      ? "Use English for all learner-facing strings (target is English)."
      : `Do NOT use English for learner explanations or glosses — use ONLY ${name}. Do not mix languages in a single field.`,
    "Where the schema requires source-language lemmas, example sentences, near-synonym lists (field `synonyms`), or antonyms, keep those in the SOURCE language only; all other learner text stays in the target language above.",
  ];
}

/** For logs — unfilled target language fields `{targetLangCode}` / `{targetLangName}`. */
export function strictTargetLanguageInstructionLinesTemplate(): string[] {
  return [
    "",
    "CRITICAL — learner output language: {targetLangName} (ISO 639-1: {targetLangCode}).",
    "Every explanation, gloss, translation line, warning, meta note, dictionary inflection `glossInTarget`, per-span segment translation, and fixed-phrase gloss meant for the learner MUST be written ONLY in {targetLangName}. Inflection labels/notes are machine-readable grammar codes, not natural-language prose.",
    'If {targetLangCode} is exactly "en": use English for all learner-facing strings (target is English). Otherwise: do NOT use English for learner explanations or glosses — use ONLY {targetLangName}. Do not mix languages in a single field.',
    "Where the schema requires source-language lemmas, example sentences, near-synonym lists (field `synonyms`), or antonyms, keep those in the SOURCE language only; all other learner text stays in the target language above.",
  ];
}

/**
 * Which language each universal word field uses — keeps the model from mixing `glossInTarget` / `function` / `grammarNoteSource`.
 */
export function wordBranchFieldLanguageInstructionLines(): string[] {
  return [
    "",
    "=== WORD BRANCH — FIELD LANGUAGE (Universal Grammar Contract) ===",
    "Apply only when content_type is `word`. Each string field is either SOURCE-language (study language) or TARGET-language (learner UI language):",
    "- `source_lang`: ISO 639-1 lowercase — detected SOURCE identity.",
    "- `lemma.term`: SOURCE — dictionary citation form.",
    "- `morphology.parts[].segment`: SOURCE surface.",
    "- `morphology.parts[].function`: TARGET — explain what each morpheme means/does in the learner’s language (e.g. “plural suffix”), not SOURCE metalanguage.",
    "- `morphology.inflections[].form`: SOURCE-oriented surface.",
    "- `morphology.inflections[].label`: canonical machine-readable grammar code only (e.g. NOM_SG, ACC_SG, DAT_SG, ABL_SG, LOC_SG, GEN_SG, NOM_PL, PAST_PART, PRES_3SG). Never natural-language labels like 'Yalın Hali' or 'Dative case'.",
    "- `morphology.inflections[].glossInTarget`: TARGET — what that inflected form means for the learner.",
    "- `morphology.inflections[].grammarNoteSource`: legacy/free-text fallback only; prefer \"\" when `label` carries the grammar code. Never put learner-facing prose here.",
    "- `semantics.directTranslation`, `semantics.explanationTarget`, `semantics.senseAlternativesByPos[].translation`: TARGET.",
    "- `semantics.collocations`: SOURCE — authentic multi-word phrases containing this lemma (study language).",
    "- `pronunciation.ipa`: SOURCE-oriented notation (IPA or conventional slashes).",
    "- `morphology.tone.description`: TARGET prose explaining the tone for the learner.",
    "- `synonyms`, `antonyms`: SOURCE — vocabulary expansions in the study language.",
    "- `examples[].source`: SOURCE sentence.",
    "- `examples[].target`: TARGET translation.",
    "- `falseFriendsWarning`: TARGET warning text when relevant.",
  ];
}

/**
 * Models often soften profane/aggressive text in the target language; added to all stages for fidelity.
 */
export function registerFidelityInstructionLines(): string[] {
  return [
    "",
    "REGISTER AND TONE FIDELITY (mandatory — every learner-facing string that conveys lexical meaning of the SOURCE, including full-sentence translation, phrase literal/idiomatic lines, dictionary glosses, example `target` lines, dictionary inflection `glossInTarget`, fixedPhrases[].meaningInTarget, AND breakdown.parts[].segmentTranslations):",
    "- You are a professional translator, not a polite paraphraser. Preserve the speaker's emotional intensity, rudeness, vulgarity, insult level, sarcasm, and venting style in the TARGET language.",
    "- If the source uses profanity, slurs, or harsh insults, use natural target-language equivalents of **similar strength** (same rough taboo level). Do NOT replace strong wording with mild euphemisms, formal office-speak, church-language, or sanitized complaints unless the SOURCE itself is already mild or euphemistic.",
    "- Do NOT bowdlerize, sanitize, \"clean up\", tone-police, or make the text reader-friendly at the expense of register. The learner must hear the same voice as in the original.",
    "- Examples of what to preserve (map crudeness, do not soften): rants like \"piece of shit\", \"buggy as fuck\", \"fix your damn mess\" must stay equally crude in the target where culturally plausible — not neutral phrases like \"very bad quality\" or \"quite problematic\".",
    "- **Semantics + register together (critical):** Rough taboo strength must match, but you must NEVER swap in a **different kind of insult** just because it is equally vulgar. Match **meaning and grammatical role**: degree intensifiers (e.g. \"as fuck\", \"so fucking\" + adjective) are NOT the same as directed personal slurs — translate them with target-language **vulgar intensifiers / colloquial degree** that modify the same adjective meaning, NOT unrelated attacks like \"son of a bitch\" / Turkish \"orospu çocuğu\" unless the source is literally addressing someone that way.",
    "- **Exclamatory interjections (critical):** \"Oh, fuck!\", \"Shit!\", \"Damn it!\", \"Fuck!\" at the start or alone are **sudden frustration/shock exclamations** — the same **speech act** in the target language (a natural profane exclamation), NOT a judgment about someone's intelligence. **WRONG:** Turkish \"Aptal gibi!\" / \"salakça!\" / \"aptalca!\" as a stand-in for \"Oh, fuck!\" — that changes meaning to \"like a fool\" and softens/warp the source. **RIGHT:** a common Turkish profane exclamation of similar taboo level used exactly when someone drops something, forgets keys, etc., then the next clause (\"I forgot my keys\") unchanged in force.",
    "- **Per-span breakdown:** `segmentTranslations` are contextual mini-glosses of `originalSpan`. If isolating a taboo token (e.g. only \"fuck\") strips away its construction and invites a wrong gloss, **use a longer originalSpan** so the model keeps sense: e.g. one part for \"as fuck\" or \"as fucking\" attached to the adjective it intensifies, or \"the fuck out of\" as one span — then translate that whole span as one vulgar intensifier phrase in the target.",
    "- If a lone profanity token must stay its own part, `segmentTranslations` must reflect **only its role in that sentence** (intensifier glue, expletive infix, sexual verb, etc.), not a random strong curse with unrelated semantics.",
    "- **gloss** (breakdown): grammatical/role/register commentary in the target language — it may NAME that a span is taboo. It must NOT be used to hide the only faithful rendering while segmentTranslations stay polite; segmentTranslations must still follow the semantics rules above (correct role, not wrong slur).",
    "- **fixedPhrases[].meaningInTarget:** same as above — if the idiom is vulgar, the gloss meaning must stay vulgar in the target, not a polite paraphrase.",
    "- **Consistency:** the top-level `translation` (sentence/paragraph) and every breakdown segment for the same sentence must agree in overall rudeness (no vulgar full sentence with sanitized per-word chips).",
    "- `meaningExplanationTarget` and similar meta-only fields may describe taboo level for teaching, but any field that is itself a translation of source material must still match that level, not contradict it with polite wording.",
  ];
}

/**
 * On profane/emotional sentences models often produce partial translations or wrong referents.
 */
export function contentCompletenessInstructionLines(): string[] {
  return [
    "",
    "CONTENT COVERAGE AND DENOTATION (mandatory for full-sentence `translation`, paragraph `translation`, phrase `idiomaticTranslation`, and any field that renders a whole source clause):",
    "- Preserve **all** propositional content: every clause, subordinate purpose/temporal stretch (e.g. \"before …\"), modal nuance, negation, and participants such as **anyone / everyone / people / this** — do NOT drop the tail of the sentence to make a shorter punchy line in the target.",
    "- Example of failure to avoid: source \"Fix your damn mess before expecting anyone to take this seriously.\" must NOT become a Turkish line that omits **expecting** + **anyone** + **take this seriously** (only keeping a vague \"ciddiye al…\" without who expects whom). Those ideas must appear explicitly or by clear natural equivalent.",
    "- **Register (rude, vulgar) must not replace correct reference:** \"mess\" / \"disorder\" / \"this situation\" is not the same as \"your job\" / \"your work\" unless the source clearly refers to employment. Keep the same **kind of thing** being criticized.",
    "- If a faithful rendering is slightly longer than a compressed slang version, **choose faithful** — completeness and correct roles beat ultra-tight slogans that lose meaning.",
  ];
}

/**
 * Prevents the top translation and the span/other fields from contradicting each other in one JSON.
 */
export function internalConsistencyInstructionLines(): string[] {
  return [
    "",
    "SINGLE-RESPONSE INTERNAL CONSISTENCY (mandatory — you emit ONE JSON object; every field must agree):",
    "- **Same story everywhere:** Any string that translates the SAME source words must use the **same lexical choice, sense, taboo level, and referent** (who/what is insulted, expletive vs intensifier, mess vs job, etc.). Do not output a polite or different-meaning gloss in `breakdown.parts[].segmentTranslations` while `translation` is vulgar, or the reverse.",
    "- **Sentence mode:** After drafting the full-sentence `translation`, align each `originalSpan`'s `segmentTranslations` so that, read together, they **do not contradict** the main translation for that span (no \"fool\" in a chip if the main line says a profane exclamation, etc.). If you change your mind about a polysemous word, update **both** the top line and the affected parts.",
    "- **Phrase mode:** `literalTranslation`, `idiomaticTranslation`, and `breakdown.parts[].segmentTranslations` must describe **one coherent reading** of the phrase — not two incompatible paraphrases.",
    "- **Dictionary mode:** When a **parent sentence** is included in the prompt, `directTranslation`, `meaningExplanationTarget` (teaching prose), and `examples[].target` must reflect the **same context-supported sense**, and `senseAlternativesByPos` must be []. When **no** parent sentence is given, `directTranslation` + `udHeadCategory` are the **dominant** sense/POS, `meaningExplanationTarget` must be \"\", alternates live in `senseAlternativesByPos` (see dictionary prompt), and `examples` should chiefly illustrate the dominant sense.",
    "- **Universal word (no parent):** `semantics.senseAlternativesByPos` must carry **all major extra senses** for polysemous/homonymous lemmas — not a single alternate. Across `semantics.directTranslation` + that array, aim for **≥3 distinct TARGET glosses** when that many real senses exist (see unified MULTIPLE SENSES ENFORCEMENT).",
    "- **Paragraph mode:** Only `translation` carries target prose — it must stay coherent from first clause to last (no mixed contradictory readings inside the same paragraph string).",
    "- **Self-check before returning:** Scan for internal clashes (register up vs down, different insult type, omitted nuance in one field only). Fix clashes — never ship contradictory sibling strings.",
  ];
}
