# Çeviri AI section özeti

Canlı dil çevirisi tek Gemini çağrısıdır: `POST /api/translate` ve `POST /api/translate-photo`. Model önce seçimi sınıflandırır (`content_type`), sonra **yalnızca o dalın** JSON alanlarını üretir.

| | |
| --- | --- |
| System prompt (text) | `buildUnifiedTranslateStaticInstruction` + `buildUnifiedTranslateDynamicPreamble` → `src/lib/translate-prompts/unified-translate.ts` |
| System prompt (photo) | `buildUnifiedTranslatePhotoStaticInstruction` + `buildUnifiedTranslatePhotoDynamicPreamble` |
| JSON şekilleri | `src/lib/translate-prompts/prompt-output-shapes.ts` |
| Response schema | `buildUnifiedTranslateResponseSchema` / `buildUnifiedTranslatePhotoResponseSchema` |
| UI etiketleri | `src/lib/extension-ui.ts` (`DEFAULT_EXTENSION_UI`) |

`isValid === false` ise nested dallar (`paragraph` / `sentence` / `phrase` / `word`) **hiç üretilmez**.

Daha geniş prompt mimarisi için: [PROMPTLAR_REHBERI.md](./PROMPTLAR_REHBERI.md).

> Multi-agent (chef + paralel skill) deneme yolu: [MULTI_AGENT_TRANSLATE.md](./MULTI_AGENT_TRANSLATE.md) — `TRANSLATE_MULTI_AGENT=1` (text **ve** photo).

---

## Senaryo → prompt → dal

| Senaryo (`content_type`) | Ne zaman | Prompt / shape | Nested kök anahtar |
| --- | --- | --- | --- |
| **paragraph** | Birden fazla cümle / uzun seçim | Unified static + `PARAGRAPH_JSON_SHAPE` | `paragraph` |
| **sentence** | Tek tam cümle | Unified static + `SENTENCE_JSON_SHAPE` | `sentence` |
| **phrase** | Deyim / kalıp / çok sözcüklü öbek (cümle değil) | Unified static + `PHRASE_JSON_SHAPE` | `phrase` |
| **word** | Tek kelime / lemma yüzeyi | Unified static + `GRAMMAR_CONTRACT_JSON_SHAPE` (+ tipoloji / pillar blokları) | `word` |
| **photo** | Görselden metin | Photo unified (aynı 4 dal + `extractedSourceText`) | kök + biri |
| **geçersiz** | Boş / gürültü | Yalnız sınıflandırma alanları | dal yok |

Kelime dalında ek koşul:

| Koşul | Dinamik blok | Etki |
| --- | --- | --- |
| Parent sentence **yok** (varsayılan) | `WORD_BRANCH_NO_PARENT_BLOCK` | `explanationTarget = ""`; çok anlamlılık → `senseAlternativesByPos` |
| Parent sentence **var** | `WORD_BRANCH_WITH_PARENT_BLOCK` | Bağlama özel gloss + `explanationTarget` düzyazı; `senseAlternativesByPos = []` |

Paylaşılan statik parçalar: `BASE_INSTRUCTIONS_LINES`, `buildTypologyRulesStaticLines`, `WORD_CONTRACT_PILLAR_LINES`, `HARD_CONSTRAINT_LINES`, `target-lang-instruction` satırları, `buildClassifyPromptStaticTasksSection`.

> Not: `buildParagraphPrompt` / `buildSentencePrompt` / `buildPhrasePrompt` / `buildDictionaryWordPrompt` dosyaları hâlâ durur; **canlı AI yolu unified** içine gömülüdür, ayrı round-trip yok. Eski flat dictionary → universal köprü: `dictionary-bridge.ts`.

---

## Section tablosu (AI alanı → UI)

### Ortak kök (her istek)

| AI alanı | Açıklama | UI |
| --- | --- | --- |
| `isValid` | Analiz üretilecek mi | — |
| `source_lang` | Kaynak dil (ISO 639-1) | Badge |
| `content_type` | Hangi dal | Kind etiketi |
| `isPrivate` | Hassas içerik bayrağı | — |
| `extractedSourceText` | Yalnız photo | Çıkarılan metin |

### `paragraph`

| AI alanı | Ne zaman dolu | UI section / görünüm | UI key (EN default) |
| --- | --- | --- | --- |
| `translation` | Her zaman (geçerli paragraf) | Ana çeviri kartı | `sectionTranslation` → Translation |
| `sentences[]` | Orijinali UTF-16 dilimleyen dizi | Tıklanabilir kaynak cümle dilimleri | (Selection / segment) |

### `sentence`

| AI alanı | Ne zaman dolu | UI section / görünüm | UI key (EN default) |
| --- | --- | --- | --- |
| `translation` | Her zaman | Ana çeviri | `sectionTranslation` → Translation |
| `falseFriendsWarning` | Yoksa `""` | Uyarı kutusu | (özel kart, key yok) |
| `breakdown.parts[]` | Tam partition zorunlu | Breakdown (hover/segment) | `sectionBreakdown` → Breakdown |
| └ `udType`, `originalSpan`, `segmentTranslations[]`, `gloss`, `isEmphasis`, `roleLabel` | Her part | Segment detayı | — |
| `fixedPhrases[]` | Yalnız gerçek deyim; yoksa `[]` | Deyim listesi | `sectionSentencePhrases` → Phrases & collocations |

### `phrase`

| AI alanı | Ne zaman dolu | UI section / görünüm | UI key (EN default) |
| --- | --- | --- | --- |
| `idiomaticTranslation` | Her zaman | Ana (hero) çeviri | `sectionTranslation` → Translation |
| `literalTranslation` | Her zaman | Literal alt satır / gloss | `sectionPhraseLiteral` → Literal gloss |
| `meta.register` | Her zaman | Bağlam meta (çoğunlukla gömülü) | `sectionPhraseContext` → Context |
| `meta.emotionalTone` | Her zaman | Bağlam meta | aynı |
| `meta.usageContext` | Her zaman | Bağlam meta | aynı |
| `breakdown.parts[]` | Partition (`roleLabel` yok) | Breakdown | `sectionBreakdown` → Breakdown |
| `breakdown.tenseAndConjugation` | Öğretilecek yoksa `""` | Tense kartı | `sectionPhraseTense` → Tense & conjugation |
| `breakdown.prepositionsOrCases` | Yoksa `""` | Prep/case kartı | `sectionPhrasePrep` → Prepositions & cases |
| `falseFriendsWarning` | Yoksa `""` | Uyarı kutusu | — |

### `word` — Universal Grammar Contract v2

| AI alanı | Ne zaman dolu | UI section / görünüm | UI key (EN default) |
| --- | --- | --- | --- |
| `grammarSchemaVersion` | Her zaman `2` | — | — |
| `metadata.typologyTag` | Tipoloji | Morph hangi blokların aktif olduğunu seçer | — |
| `metadata.scriptDirection` | `ltr` / `rtl` | Layout | — |
| `metadata.pos` | UD POS | Hero POS | — |
| `lemma.term` / `lemma.isLemma` | Her zaman | Hero lemma | `sectionLemma` → Lemma |
| `semantics.directTranslation` | Her zaman | Ana gloss | `quickGlossTitle` → Translation |
| `semantics.explanationTarget` | Parent **varsa** düzyazı; yoksa `""` | Açıklama (çoğunlukla gloss ile) | — |
| `semantics.register` | FORMAL / INFORMAL / SLANG / VULGAR | (çoğunlukla hero/meta) | — |
| `semantics.senseAlternativesByPos[]` | Parent yok + çok anlamlılık; parent varsa `[]` | Alternatif anlam satırları | (Translation kartı altında) |
| `semantics.collocations[]` | Varsa | Liste | `sectionCollocations` → Collocations |
| `pronunciation.ipa` | Varsa | IPA kartı | `sectionPronunciation` → Pronunciation |
| `morphology.parts[]` | **AGGLUTINATIVE** (aksi halde `null`) | Morfem tablosu | Hardcoded **Morphemes** |
| `morphology.inflections[]` | **FUSIONAL** (+ aspect vb.) | Form tablosu | `sectionWordForms` → Forms |
| `morphology.genderInfo` | Artikel / cinsiyet dilleri | Hero artikel/cinsiyet | — |
| `morphology.tone` | **ISOLATING** / tonal | Ton kartı | Hardcoded **Tone** |
| `morphology.rootSystem` | **INTROFLEXIVE**; `parts` zorunlu `null` | Kök + kalıp | `sectionRootPattern` → Root & pattern |
| `synonyms[]` | SOURCE, max ~5 | Liste | `sectionSynonyms` → Near-synonyms |
| `antonyms[]` | SOURCE | Liste | `sectionAntonyms` → Antonyms |
| `examples[]` | `source` / `target` / `isFigurative` | Örnekler (figüratif son satır kuralı) | `sectionExamples` → Examples |
| `falseFriendsWarning` | Yoksa `""` | Uyarı | — |

Tipoloji → morph özeti:

| `typologyTag` | Aktif morph | Tipik `null` |
| --- | --- | --- |
| AGGLUTINATIVE | `parts` | — |
| FUSIONAL | `inflections` (`label` = `NOM_SG` vb. kod) | — |
| ISOLATING | `tone` | `inflections` genelde null |
| INTROFLEXIVE | `rootSystem` | `parts` **zorunlu null** |

---

## Hızlı bakış: hangi UI section hangi senaryoda?

| UI section (EN) | paragraph | sentence | phrase | word |
| --- | :---: | :---: | :---: | :---: |
| Translation | ✓ | ✓ | ✓ (idiomatic) | ✓ (directTranslation) |
| Literal gloss | | | ✓ | |
| Context / meta | | | ✓ | |
| Breakdown | | ✓ | ✓ | |
| Phrases & collocations | | ✓ (`fixedPhrases`) | | |
| Tense & conjugation | | | ✓ | |
| Prepositions & cases | | | ✓ | |
| Pronunciation | | | | ✓ |
| Morphemes | | | | ✓ (agglutinative) |
| Forms | | | | ✓ (fusional) |
| Tone | | | | ✓ (isolating) |
| Root & pattern | | | | ✓ (introflexive) |
| Collocations | | | | ✓ |
| Near-synonyms | | | | ✓ |
| Antonyms | | | | ✓ |
| Examples | | | | ✓ |
| false-friends uyarısı | | ✓ | ✓ | ✓ |
| Kaynak cümle dilimleri | ✓ | | | |

---

## Depolama / eski UI (AI üretmez)

Canlı Gemini çıktısı web/workspace’te çoğu yerde `LearnerAnalysisJson`’a köprülenir (`translate-workspace-bridge.ts`, `dictionary-bridge.ts`). Bu şema AI’ya ayrı prompt olarak gitmez; alanlar:

| Learner alanı | Tipik kaynak |
| --- | --- |
| `translation` | dal çevirisi / `directTranslation` |
| `analysis.meaning` | explanation / senses / paragraf cümleleri |
| `analysis.grammar` | tipoloji · POS özeti |
| `analysis.synonyms` / `antonyms` / `collocations` | word dalı |
| `analysis.breakdown` | sentence/phrase parts (farklı alan adları) |
| `analysis.variation` | sentence paraphrase (eski) |
| `sourcePronunciation` | IPA |
| `examples` | word examples |
| `grammarContract` | ham UniversalWord v2 önbelleği |

Eski library kartları: `sectionMeaning`, `sectionGrammar`, `sectionVariation` (`sidepanel` learner render).
