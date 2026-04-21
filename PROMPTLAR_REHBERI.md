# Çeviri prompt mimarisi ve beklenen çıktılar

Bu belge, projede **Gemini’ye giden metinlerin** nasıl kurulduğunu ve **hangi yapılandırılmış JSON’u** geri istediğimizi anlatır. Kod kaynağı: `src/lib/translate-prompts/` ve `POST /api/translate` içindeki tek üretim hattı.

---

## Özet: Üretimde kaç tür “AI çağrısı” var?

**Çeviri analizi için tek yol**: Oturum açılmış kullanıcı, önbellekten düşmediyse sunucu **bir kez** `model.generateContent` çağırır. Prompt **`buildUnifiedTranslatePrompt`** ile üretilir; önce **`BASE_INSTRUCTIONS_LINES`** ve modüler bloklar (`parts/`), kelime dalında **`GRAMMAR_CONTRACT_JSON_SHAPE`** özeti ve **`buildUniversalWordBranchSchema`** ile tam şema; kök **`buildUnifiedTranslateResponseSchema`** ile Gemini’ye “structured output” olarak verilir (`responseMimeType: application/json`).

`buildClassifyPrompt` (`classify.ts`) **ayrı bir tam prompt** olarak da tanımlıdır; fakat repo içinde şu an **yalnızca birleşik akışta** `buildClassifyPromptBodyAfterShape` yeniden kullanılıyor — yani sınıflandırma metni **unified prompt’un parçası** olarak gidiyor, ikinci bir round-trip yok.

**NDJSON** (`Accept: application/x-ndjson`): Aynı Gemini pipeline’ı; fark yalnızca HTTP cevabının satır satır akması ve ara aşamada `classified` bilgisinin istemciye itilmesi.

---

## AI’ya ne zaman gidiyoruz? (prompt öncesi)

Prompt **o an üretilmez**; önce route önbellekleri kontrol edilir:

1. **Parmak izi önbelleği** (`content_fingerprint` + kullanıcı): Daha önce kaydedilmiş paragraf / cümle / öbek / **dictionary** satırı varsa Gemini çağrılmaz.
2. **Global kelime önbelleği** (`translate_word_analyses` v0): Tek token ve uygun koşullarda yine çağrı yok.

Bu koşullar sağlanmazsa **aşağıdaki unified prompt** tek seferde gider.

---

## Unified prompt — parça parça ne gidiyor?

Kaynak: `unified-translate.ts` içindeki `buildUnifiedTranslatePrompt`.

| Sıra | Blok | İçerik / amaç |
| --- | --- | --- |
| 1 | Çekirdek rol (kelime dalı odaklı) | `BASE_INSTRUCTIONS_LINES` (`parts/base-instructions.ts`): LingoFlow evrensel işlemci, yalnızca şemaya uygun tek JSON; kelime dalında **grammarSchemaVersion 2** Universal Grammar Contract; tipoloji önce, UD kaba POS, yoksa `null` (sahte `"N/A"` yok); CONTRACT PILLARS’a atıf. |
| 2 | Birleşik rol + çıktı | Ardından: “You are **also** a language-learning assistant…”, tek nesnede sınıflandırma + geçerliyse tam analiz, markdown yok (`unified-translate.ts`). |
| 3 | Kök şema özeti | `appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE)` — `isValid`, `source_lang`, `content_type`, `isPrivate` + nested dalların özeti (`word` altında `UniversalWord` / v2). |
| 4 | Dört iç şekil | Sırayla `PARAGRAPH_JSON_SHAPE`, `SENTENCE_JSON_SHAPE`, `PHRASE_JSON_SHAPE`, **`GRAMMAR_CONTRACT_JSON_SHAPE`** — birleşik akışta kelime dalı **artık düz `DICTIONARY_JSON_SHAPE` değil**; Evrensel Dilbilgisi Sözleşmesi özeti (`prompt-output-shapes.ts`). |
| 5 | **Sınıflandırma gövdesi** | `buildClassifyPromptBodyAfterShape` — seçim üç tırnakta, dil sıralaması, `isValid` / `content_type` / `isPrivate`, `source_lang` kuralları. |
| 6 | Tipoloji kuralları | `buildTypologyRulesLines` (`parts/typology-rules.ts`): AGGLUTINATIVE / FUSIONAL / ISOLATING / INTROFLEXIVE kelime dalı üretim kuralları; tercih edilen kaynak dil `tr`/`de`/… ise ek “focused hints”. |
| 7 | Sözleşme sütunları | `WORD_CONTRACT_PILLAR_LINES` (`parts/word-contract-pillars.ts`): lemma bütünlüğü, atomik segmentler, fusional paradigm tamlığı, introflexive derinlik. |
| 8 | Birleşik analiz kuralları | `isValid === true` iken **tam bir** dal anahtarı; diğerleri omit. |
| 9–12 | Hedef dil, kayıt, tamlık, iç tutarlılık | `strictTargetLanguageInstructionLines`, `registerFidelityInstructionLines`, `contentCompletenessInstructionLines`, `internalConsistencyInstructionLines` (`target-lang-instruction.ts`). Kelime için şema alan adları birleşik yapıda `word.semantics.*` (aşağıda); talimat metninde yer yer eski “dictionary” düz alan adları kavramsal olarak geçebilir. |
| 13 | Dal özetleri + tekrarlar | Paragraf / cümle / öbek özetleri; kelime: **grammarSchemaVersion 2** — `lemma.term`, `metadata.pos`, `morphology`, `semantics`, `pronunciation`. |
| 14 | Üst cümle (kelime) | `parentSentence` varsa bağlam; **kelime dalı anlambilim** — `semantics.directTranslation`, `semantics.explanationTarget`, `semantics.senseAlternativesByPos` kuralları (`unified-translate.ts` içindeki “Word branch — semantics” bloğu). |
| 15 | Sert kısıtlar | `HARD_CONSTRAINT_LINES` (`parts/hard-constraint.ts`): şema dışına çıkma, kelime dalında uygulanmayan özellikler için `null`, kayıt sadakati. |

### Modele **dinamik olarak enjekte edilen** veriler

- **`selectedText`**: Kullanıcının seçtiği metin — promptta **aynen** (trim edilmiş body alanı).
- **`targetLangCode` / `targetLangName`**: Hedef dil (ISO + görünen ad).
- **`sourceLangRanking`**: `translate_profile_stats` kaynaklı yüzde sıralı dil listesi JSON olarak — **eş sesli / karışık yazım** için tie-breaker (birinci dil “en sık”).
- **`preferredSourceLang`**: Profilde sabit kaynak dil varsa **zorunlu blok**: Latin metinde `source_lang` genelde bu kod olmalı; Kiril/Arapça/CJK vb. için route zaten kilidi gevşetir (`selectionAllowsProfileLock` ile uyumlu talimatlar).
- **`parentSentence`**: Varsa kelime dallanması için bağlam paragrafı — yine **aynen** string olarak eklenir.

Bu sayede “AI’ya birebir ne gidiyor?” sorusunun cevabı: **sabit İngilizce talimat blokları + şema özetleri + kullanıcı metni + JSON istatistikleri + opsiyonel üst cümle**.

---

## Gemini’den ne istiyoruz? (çıktı şeması)

`buildUnifiedTranslateResponseSchema()` kökte `buildClassifyResponseSchema` alanlarını birleştirir ve köke dört dal için tam **nested schema** ekler: `paragraph` / `sentence` / `phrase` için ilgili `buildParagraphResponseSchema` vb.; **`word`** için **`buildUniversalWordBranchSchema()`** (`universal-word.ts`).

### Kök alanlar (her zaman)

| Alan | Beklenti |
| --- | --- |
| `isValid` | Anlamlı dil içeriği mi? (Boş, saf gürültü, anlamsız tuş vuruşu → `false`.) |
| `source_lang` | Seçimin **yazıldığı** dil — ISO 639-1; talimatlarda İngilizce vs İskandinav karışımı gibi detaylı kurallar promptta var. |
| `content_type` | `paragraph` \| `sentence` \| `phrase` \| `word` |
| `isPrivate` | Yalnızca çok hassas riskler (kimlik, banka, şiddet tehdidi vb.); sıradan küfür → `false` (öğrenilebilir olsun diye). |

### `isValid === true` ise

**Tam olarak bir** anahtar dolu: `content_type` ile aynı isim (`paragraph` / `sentence` / `phrase` / `word`). İçerik:

| Dal | Ne talep ediyoruz (özet) |
| --- | --- |
| **paragraph** | Tam paragraf çevirisi + `sentences[]` ile orijinal seçimin **UTF-16 indeksleriyle** dilimlenmesi (boşluk bırakmadan tüm seçim kapsanır). |
| **sentence** | Tam cümle çevirisi + `breakdown.parts[]` seçilen metni **partition** eder (UD tipi, span çevirileri, gloss, emphasis). `fixedPhrases` yalnız gerçek deyimler için. |
| **phrase** | Literal + idiomatic çeviri + meta (register, ton, bağlam) + breakdown + öbek için tense/case notları; “stuttering” yasağı. |
| **word** | **grammarSchemaVersion 2** Universal Grammar Contract: `metadata` (typologyTag, scriptDirection, pos), `lemma.term` / `isLemma`, `morphology` (parts, inflections, genderInfo, tone, rootSystem), `semantics` (`directTranslation`, `explanationTarget`, `register`, `senseAlternativesByPos`, `collocations`), `pronunciation` (ipa), `synonyms` / `antonyms`, `examples`, `falseFriendsWarning`. Gemini şeması: `buildUniversalWordBranchSchema()` (`universal-word.ts`). Eski düz sözlük şekli `DICTIONARY_JSON_SHAPE` yalnızca `dictionary-word.ts` içindeki ayrı isteğe bağlı prompt için dosyada duruyor; üretimdeki birleşik akış **`GRAMMAR_CONTRACT_JSON_SHAPE` + `buildUniversalWordBranchSchema`**. |

### `isValid === false` ise

Dal anahtarları hiç gelmemeli. Route bunu **422** ile kullanıcıya “anlamlı seçim değil” mesajına çevirir.

---

## Prompt ile çıktının tutarlılığı

- **Şema**: Gemini `responseSchema` ile kısıtlanır; parse sonrası kod `normalize*` ve `is*Payload` / kelime için `normalizeUniversalWordPayload` ve `isUniversalWordContract` ile tekrar doğrular (ör. paragraf indeksleri `validateParagraphAgainstOriginal`).
- **Kaynak dil kilidi**: Modelden gelen `source_lang` rozette gösterilir; veritabanına yazılan kaynak dil `resolveSourceLangForStorage` ile birleştirilir (ASCII tek Latin token vs profil tercihi — `route.ts`).
- **Analiz içeriği**: `extractAnalysisNested` ile kökten dal çekilir; kelime yükü tipi `UniversalWordContract` (`grammar-contract.ts`). Önbellek / eski kayıtlar için `learnerJsonToUniversalWordContract` ve `coerceWordAnalysisPayload` (`dictionary-bridge.ts`); gerekirse eski düz sözlük gövdesi `dictionaryPayloadToLearnerAnalysis` ile işlenir.

---

## Hızlı dosya haritası

| Dosya | Rol |
| --- | --- |
| `unified-translate.ts` | Birleşik prompt metni + `buildUnifiedTranslateResponseSchema` + `extractAnalysisNested` |
| `classify.ts` | Sınıflandırma gövdesi (`buildClassifyPromptBodyAfterShape`), `buildClassifyResponseSchema` |
| `prompt-output-shapes.ts` | `UNIFIED_TRANSLATE_ROOT_SHAPE`, `GRAMMAR_CONTRACT_JSON_SHAPE`, paragraf/cümle/öbek şekilleri; `DICTIONARY_JSON_SHAPE` (legacy ayrı prompt) |
| `paragraph.ts` / `sentence.ts` / `phrase.ts` | İlgili dal için `build*ResponseSchema` |
| `universal-word.ts` | Kelime dalı tam JSON Schema + `normalizeUniversalWordContract` / `isUniversalWordContract` |
| `grammar-contract.ts` | `UniversalWordContract` TypeScript tipi ve sabit enum’lar (tipoloji, kayıt, morfem türleri) |
| `parts/base-instructions.ts`, `parts/hard-constraint.ts`, `parts/typology-rules.ts`, `parts/word-contract-pillars.ts` | Birleşik promptun modüler İngilizce blokları |
| `dictionary-word.ts` | Eski/alternatif kelime promptu (`DICTIONARY_JSON_SHAPE`); ana hat birleşik akışta kullanılmaz |
| `target-lang-instruction.ts` | Hedef dil, kayıt sadakati, tamlık, iç tutarlılık |
| `types.ts` | API yanıt tipleri; `word` verisi `UniversalWordContract` |
| `dictionary-bridge.ts` | Evrensel sözlük gövdesi birleştirme / eski forma koersiyon |
| `src/app/api/translate/route.ts` | `generateContent` hattı, önbellek, normalizasyon |

---

## Bakım notu

Yeni bir dal veya alan eklerken sırayla güncellenmesi gerekenler: ilgili `*_JSON_SHAPE` metni (prompt okunabilirliği), `build*ResponseSchema` veya kelime için `grammar-contract.ts` + `universal-word.ts`, `parts/*` sabit blokları (gerekirse), sunucudaki normalizasyon ve doğrulama (`normalize*` / `normalizeUniversalWordPayload` / `isUniversalWordContract`), `dictionary-bridge` dönüşümleri, istemci tipleri. Bu belge davranışı özetler; tek doğruluk kaynağı her zaman kod ve şema dosyalarıdır.

---

## Ek: Şu an üretimde kullanılan prompt metinleri (koddan birebir)

Aşağıdaki metinler `src/lib/translate-prompts/` içeriğinin **aynısıdır**; yalnızca şablon genişletmesi yapılmıştır: `prompt-output-shapes.ts` içinde `type UdType = ${UD_UNION}` ifadesi, `ALLOWED_UD_TYPES.join(" | ")` ile aynı olan şu birleşime çevrilmiştir:

`NOUN | VERB | ADJ | ADV | PRON | DET | ADP | AUX | CONJ | SCONJ | PART | PUNCT | SYM | X`

**Birleşim** (`unified-translate.ts` → `buildUnifiedTranslatePrompt` → `.join("\n")`): `BASE_INSTRUCTIONS_LINES` → birleşik rol satırları → `appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE)` → “Nested shapes” + dört blok (`PARAGRAPH`, `SENTENCE`, `PHRASE`, **`GRAMMAR_CONTRACT`**) → `=== Classification + selection ===` + `buildClassifyPromptBodyAfterShape` → `buildTypologyRulesLines` → `WORD_CONTRACT_PILLAR_LINES` → `=== Combined analysis rules ===` + hedef dil satırı + `strictTargetLanguageInstructionLines` … → dal özetleri → isteğe bağlı `parentSentence` / kelime anlambilim kuralları → fusional `grammarNoteSource` notu + `HARD_CONSTRAINT_LINES`.

**Dinamik parçalar** (istek başına değişir):

- `SELECTED_TEXT` → `input.selectedText`
- `TARGET_LANG_CODE` → `input.targetLangCode` (örn. `tr`)
- `TARGET_LANG_NAME` → `input.targetLangName` (örn. `Turkish`)
- `SOURCE_LANG_RANKING_JSON` → `JSON.stringify(sourceLangRanking)` veya sıra bloğu hiç eklenmez
- `PREFERRED_SOURCE` → profil kaynak dil ISO kodu (`preferredSourceLang`, uzunluk ≥ 2); aksi halde “fixed default source” blokları yoktur
- `PARENT_SENTENCE` → istemci `parentSentence`; boşsa `parentCtx` ve kelime dalı ek kuralları farklı varyant kullanır

---

### `PROMPT_JSON_SHAPE_BANNER` (`prompt-output-shapes.ts`)

```
=== Exact JSON root object shape (TypeScript-like summary; must match response schema) ===
```

`appendJsonShapeBlock(shapeBody)` çıktısı: boş satır + banner + `shapeBody` + boş satır.

---

### `UNIFIED_TRANSLATE_ROOT_SHAPE` (`prompt-output-shapes.ts`)

```
type ContentType = "paragraph" | "sentence" | "word" | "phrase";

interface Root {
  isValid: boolean;
  source_lang: string;
  content_type: ContentType;
  isPrivate: boolean;
  // If isValid is false: omit paragraph, sentence, phrase, word entirely.
  // If isValid is true: include exactly ONE nested object — key MUST match content_type:
  paragraph?: { translation: string; sentences: { text: string; startIndex: number; endIndex: number }[] };
  sentence?: { translation: string; falseFriendsWarning: string; breakdown: object; fixedPhrases: object[] };
  phrase?: { literalTranslation: string; idiomaticTranslation: string; meta: object; breakdown: object; falseFriendsWarning: string };
  word?: UniversalWord; // grammarSchemaVersion 2 — GRAMMAR_CONTRACT_JSON_SHAPE ile aynı aile
}
```

---

### `GRAMMAR_CONTRACT_JSON_SHAPE` (`prompt-output-shapes.ts`)

Birleşik çeviri promptunda kelime dalının metin özeti budur (tam şema `universal-word.ts` içinde):

```
type UdType = NOUN | VERB | ADJ | ADV | PRON | DET | ADP | AUX | CONJ | SCONJ | PART | PUNCT | SYM | X;
type TypologyTag = "AGGLUTINATIVE" | "FUSIONAL" | "ISOLATING" | "INTROFLEXIVE";
type Register = "FORMAL" | "INFORMAL" | "SLANG" | "VULGAR";
type MorphemeKind = "ROOT" | "INFLECTIONAL" | "DERIVATIONAL";

interface UniversalWord {
  grammarSchemaVersion: 2;
  metadata: {
    typologyTag: TypologyTag;
    scriptDirection: "ltr" | "rtl";
    pos: UdType;
  };
  lemma: { term: string; isLemma: boolean };
  morphology: {
    parts: { segment: string; type: MorphemeKind; function: string }[] | null;
    inflections: { form: string; label: string; isIrregular: boolean; aspect: string | null; glossInTarget: string; grammarNoteSource: string }[] | null;
    genderInfo: { article: string; gender: "MASCULINE" | "FEMININE" | "NEUTER" } | null;
    tone: { mark: string; description: string } | null;
    rootSystem: { root: string; pattern: string } | null;
  };
  semantics: {
    directTranslation: string;
    explanationTarget: string;
    register: Register;
    senseAlternativesByPos: { pos: UdType; translation: string }[];
    collocations: string[];
  };
  pronunciation: { ipa: string };
  synonyms: string[];
  antonyms: string[];
  examples: { source: string; target: string }[];
  falseFriendsWarning: string;
}

interface Root extends UniversalWord {}
```

---

### `PARAGRAPH_JSON_SHAPE` (`prompt-output-shapes.ts`)

```
interface SentenceSlice {
  text: string;              // MUST === original.slice(startIndex, endIndex)
  startIndex: number;        // inclusive, UTF-16 code units (JavaScript string indices)
  endIndex: number;          // exclusive
}

interface Root {
  translation: string;       // full paragraph in target language; no dropped clauses; keep same referents (mess vs job)
  sentences: SentenceSlice[]; // ordered, non-overlapping, cover entire original
}
```

---

### `SENTENCE_JSON_SHAPE` (`prompt-output-shapes.ts`, `UdType` genişletilmiş)

```
type UdType = NOUN | VERB | ADJ | ADV | PRON | DET | ADP | AUX | CONJ | SCONJ | PART | PUNCT | SYM | X;

interface BreakdownPart {
  udType: UdType;
  originalSpan: string;      // parts together must cover the full sentence with no gaps
  segmentTranslations: string[]; // at least one; target language; match source rudeness (no mild-only euphemisms for profane spans)
  gloss: string;             // non-empty; target language; grammar/register — not a substitute polite translation
  isEmphasis: boolean;
  roleLabel: string;         // may be "" if none
}

interface FixedPhraseInSentence {
  sourceSpan: string;        // exact substring from the source sentence
  meaningInTarget: string;   // idiom/collocation sense in target language; preserve vulgarity if source phrase is vulgar
}

interface Root {
  translation: string;  // full content + tone; do not omit "before…" tails or swap mess→job
  falseFriendsWarning: string;  // "" if none
  breakdown: {
    parts: BreakdownPart[];
  };
  fixedPhrases: FixedPhraseInSentence[];  // ONLY true idioms / non-literal phrasal verbs; [] if none — not plain grammar
}
```

---

### `PHRASE_JSON_SHAPE` (`prompt-output-shapes.ts`, `UdType` genişletilmiş)

```
type UdType = NOUN | VERB | ADJ | ADV | PRON | DET | ADP | AUX | CONJ | SCONJ | PART | PUNCT | SYM | X;

interface BreakdownPart {
  udType: UdType;
  originalSpan: string;
  segmentTranslations: string[]; // match source taboo level per span
  gloss: string;                 // grammar/register note; not polite replacement for rude spans
  isEmphasis: boolean;
}

interface Root {
  literalTranslation: string;  // single coherent gloss; no repeated tokens like "X, X X"
  idiomaticTranslation: string; // one natural equivalent; no stuttering duplicates
  meta: {
    register: string;
    emotionalTone: string;
    usageContext: string;
  };
  breakdown: {
    parts: BreakdownPart[];
    tenseAndConjugation: string;  // "" if nothing to teach (invariable phrase)
    prepositionsOrCases: string;
  };
  falseFriendsWarning: string;  // "" if none
}
```

---

### `DICTIONARY_JSON_SHAPE` (`prompt-output-shapes.ts`) — birleşik akışta kullanılmıyor

Bu şekil hâlâ dosyada tanımlı ve **`dictionary-word.ts`** ile üretilen ayrı kelime promptunda kullanılabilir; **`buildUnifiedTranslatePrompt`** ise kelime dalı için **`GRAMMAR_CONTRACT_JSON_SHAPE`** gösterir ve yanıt şeması **`buildUniversalWordBranchSchema`** ile üretilir. Alan adları düz `udHeadCategory` / `meaningExplanationTarget` vb. iken v2 sözleşmede `metadata.pos`, `semantics.explanationTarget` vb. altında gruplanmıştır.

---

### `buildClassifyPromptBodyAfterShape` gövdesi (`classify.ts`)

Sabit metin blokları sırayla birleşir; başta **isteğe bağlı** bloklar vardır.

**A) `preferredSourceLang` uzunluğu ≥ 2 ise (pref = o kod):**

```
=== FIXED DEFAULT SOURCE LANGUAGE (MANDATORY) ===
The learner chose DEFAULT INPUT LANGUAGE in settings: ISO 639-1 "PREFERRED_SOURCE".
Unless the selection uses a writing system that cannot be that language (Greek, Cyrillic, Arabic, Hebrew, CJK, Thai, Devanagari, etc.), you MUST set source_lang to exactly this two-letter code.
Homographs and identical spellings across Latin languages (e.g. "burro" Spanish donkey vs Italian butter, Portuguese/French/Spanish overlaps) MUST use the user's preferred code — never pick a different Latin language because it is statistically more common.
Do not override this with "most likely" or "default" Spanish/English guesses.

```

**B) `sourceLangRanking` dizisi boş değilse:**

```
The learner often translates FROM these languages (ordered by PRIORITY — first = most frequent):
SOURCE_LANG_RANKING_JSON
Use this list ONLY as a tie-breaker when the same surface form could plausibly belong to two or more languages (e.g. identical spelling in different languages).
Never pick a language from this list when the selection's script, spelling, and vocabulary clearly point to a different language.

```

**C) Ortak gövde — `preferredSourceLang` uzunluğu ≥ 2 ise `source_lang rules` şu blok:**

```
source_lang rules (critical) — fixed default source language is ON:
- You MUST output source_lang = "PREFERRED_SOURCE" for this selection if the text is compatible with that language (Latin script text, including words shared with other Latin languages).
- Only use a different ISO code if the text clearly uses another script (e.g. Cyrillic, Greek, Arabic) or is unmistakably not written in the preferred language.

```

**D) Profil kilidi yoksa (kaynak dil kodu iki karakterden kısa / yok) `source_lang rules` şu blok:**

```
source_lang rules (critical):
- Decide source_lang from the ACTUAL orthography and wording of the selection, not from the learner's habits.
- Vietnamese (vi) uses Latin letters with distinctive diacritics (ă â đ ê ô ơ ư and tone marks). Plain ASCII words like "catch" or "hello" are not Vietnamese unless the whole selection is unmistakably Vietnamese in context.
- If the selection is unambiguously in one language, output that code even if it is not first in the learner priority list.
- English vs Scandinavian/Dutch (nb, nn, no, sv, da, nl): do NOT output nb/nn/no/sv/da/nl unless the vocabulary and grammar clearly match that language (e.g. Norwegian "jeg", "og", "ikke", "på"; Dutch "het", "niet", "jij").
- Global English colloquial, profanity, or UI strings using English contractions (it's, don't), pronoun I, articles the/a, and common verbs like forgot/remember/keys are **en** — not Norwegian Bokmål.
- Examples that MUST be source_lang "en": "Oh, fuck! I forgot my keys.", "It's slow as hell", "What the hell happened?"

```

**E) Devamı (her zaman):**

```
Learner target (explanation) language code: "TARGET_LANG_CODE".

Tasks:
1) isValid: Can a learner study this selection as language content?
   - Set TRUE for: normal words (even one token), short fragments, idioms, full sentences, paragraphs, numbers mixed with words, hashtags/handles if they contain a clear lexical word, and any text that a translator could render in another language.
   - Examples that MUST be TRUE: "texts", "hello", "a", "OK", "DNA", "résumé", "こんにちは" (with script), "2024 budget".
   - Set FALSE only for: blank/whitespace; lone punctuation with no letters; random keysmash ("asdfgh"); unreadable noise; strings that are clearly not language (e.g. only "###" or "..." with no words).
   - Do NOT reject short or common English (or other) words as "not meaningful enough" — if it is a real lexical item, it is valid.
2) source_lang: ISO 639-1 two-letter code for the language the selection is written in.
3) content_type: "paragraph" if multiple sentences or clearly a block of prose (even without perfect punctuation).
"sentence" if roughly one sentence or main clause.
"phrase" if fixed expression / idiom / short non-sentential chunk.
"word" if a single lexical item (possibly hyphenated compound).
4) isPrivate: true only for highly sensitive risks (live credentials, payment/bank data, government IDs, full street address + identifiable person, credible violent threat). Ordinary profanity or insults in a rant → false.

UD reminder (for your own reasoning only): allowed coarse POS tags if needed later: [NOUN, VERB, ADJ, ADV, PRON, DET, ADP, AUX, CONJ, SCONJ, PART, PUNCT, SYM, X]

Selected text:
"""
SELECTED_TEXT
"""
```

(UD listesi, `ud-codes.ts` içindeki `udTypesConstraintText()` ile aynıdır; yukarıdaki satırla bire bir eşleşir.)

---

### `strictTargetLanguageInstructionLines` (`target-lang-instruction.ts`)

`TARGET_LANG_CODE` → `tl`, `TARGET_LANG_NAME` → `name` olarak:

```
CRITICAL — learner output language: TARGET_LANG_NAME (ISO 639-1: TARGET_LANG_CODE).
Every explanation, gloss, translation line, warning, meta note, dictionary inflection `glossInTarget`, per-span segment translation, and fixed-phrase gloss meant for the learner MUST be written ONLY in TARGET_LANG_NAME. (Kelime dalında `morphology.inflections[].grammarNoteSource` kaynak dilde kalır; düz sözlük şemasındaki `grammarNoteSource` ile aynı rol.)
```

Sonraki satır:

- `tl === "en"` ise: `Use English for all learner-facing strings (target is English).`
- değilse: `Do NOT use English for learner explanations or glosses — use ONLY TARGET_LANG_NAME. Do not mix languages in a single field.`

Ve:

```
Where the schema requires source-language lemmas, example sentences, near-synonym lists (field `synonyms`), or antonyms, keep those in the SOURCE language only; all other learner text stays in the target language above.
```

---

### `registerFidelityInstructionLines` (`target-lang-instruction.ts`) — tam metin

```
REGISTER AND TONE FIDELITY (mandatory — every learner-facing string that conveys lexical meaning of the SOURCE, including full-sentence translation, phrase literal/idiomatic lines, dictionary glosses, example `target` lines, dictionary inflection `glossInTarget`, fixedPhrases[].meaningInTarget, AND breakdown.parts[].segmentTranslations):
- You are a professional translator, not a polite paraphraser. Preserve the speaker's emotional intensity, rudeness, vulgarity, insult level, sarcasm, and venting style in the TARGET language.
- If the source uses profanity, slurs, or harsh insults, use natural target-language equivalents of **similar strength** (same rough taboo level). Do NOT replace strong wording with mild euphemisms, formal office-speak, church-language, or sanitized complaints unless the SOURCE itself is already mild or euphemistic.
- Do NOT bowdlerize, sanitize, "clean up", tone-police, or make the text reader-friendly at the expense of register. The learner must hear the same voice as in the original.
- Examples of what to preserve (map crudeness, do not soften): rants like "piece of shit", "buggy as fuck", "fix your damn mess" must stay equally crude in the target where culturally plausible — not neutral phrases like "very bad quality" or "quite problematic".
- **Semantics + register together (critical):** Rough taboo strength must match, but you must NEVER swap in a **different kind of insult** just because it is equally vulgar. Match **meaning and grammatical role**: degree intensifiers (e.g. "as fuck", "so fucking" + adjective) are NOT the same as directed personal slurs — translate them with target-language **vulgar intensifiers / colloquial degree** that modify the same adjective meaning, NOT unrelated attacks like "son of a bitch" / Turkish "orospu çocuğu" unless the source is literally addressing someone that way.
- **Exclamatory interjections (critical):** "Oh, fuck!", "Shit!", "Damn it!", "Fuck!" at the start or alone are **sudden frustration/shock exclamations** — the same **speech act** in the target language (a natural profane exclamation), NOT a judgment about someone's intelligence. **WRONG:** Turkish "Aptal gibi!" / "salakça!" / "aptalca!" as a stand-in for "Oh, fuck!" — that changes meaning to "like a fool" and softens/warp the source. **RIGHT:** a common Turkish profane exclamation of similar taboo level used exactly when someone drops something, forgets keys, etc., then the next clause ("I forgot my keys") unchanged in force.
- **Per-span breakdown:** `segmentTranslations` are contextual mini-glosses of `originalSpan`. If isolating a taboo token (e.g. only "fuck") strips away its construction and invites a wrong gloss, **use a longer originalSpan** so the model keeps sense: e.g. one part for "as fuck" or "as fucking" attached to the adjective it intensifies, or "the fuck out of" as one span — then translate that whole span as one vulgar intensifier phrase in the target.
- If a lone profanity token must stay its own part, `segmentTranslations` must reflect **only its role in that sentence** (intensifier glue, expletive infix, sexual verb, etc.), not a random strong curse with unrelated semantics.
- **gloss** (breakdown): grammatical/role/register commentary in the target language — it may NAME that a span is taboo. It must NOT be used to hide the only faithful rendering while segmentTranslations stay polite; segmentTranslations must still follow the semantics rules above (correct role, not wrong slur).
- **fixedPhrases[].meaningInTarget:** same as above — if the idiom is vulgar, the gloss meaning must stay vulgar in the target, not a polite paraphrase.
- **Consistency:** the top-level `translation` (sentence/paragraph) and every breakdown segment for the same sentence must agree in overall rudeness (no vulgar full sentence with sanitized per-word chips).
- `meaningExplanationTarget` and similar meta-only fields may describe taboo level for teaching, but any field that is itself a translation of source material must still match that level, not contradict it with polite wording.
```

*(Birleşik kelime dalında öğretici üslup alanı `word.semantics.explanationTarget`; `meaningExplanationTarget` satırı eski düz sözlük adına gönderme yapıyor.)*

*(Not: `registerFidelityInstructionLines` dizisinin ilk elemanı `""`; birleştirilmiş promptta fazladan satır aralığı yaratır.)*

---

### `contentCompletenessInstructionLines` (`target-lang-instruction.ts`) — tam metin

```
CONTENT COVERAGE AND DENOTATION (mandatory for full-sentence `translation`, paragraph `translation`, phrase `idiomaticTranslation`, and any field that renders a whole source clause):
- Preserve **all** propositional content: every clause, subordinate purpose/temporal stretch (e.g. "before …"), modal nuance, negation, and participants such as **anyone / everyone / people / this** — do NOT drop the tail of the sentence to make a shorter punchy line in the target.
- Example of failure to avoid: source "Fix your damn mess before expecting anyone to take this seriously." must NOT become a Turkish line that omits **expecting** + **anyone** + **take this seriously** (only keeping a vague "ciddiye al…" without who expects whom). Those ideas must appear explicitly or by clear natural equivalent.
- **Register (rude, vulgar) must not replace correct reference:** "mess" / "disorder" / "this situation" is not the same as "your job" / "your work" unless the source clearly refers to employment. Keep the same **kind of thing** being criticized.
- If a faithful rendering is slightly longer than a compressed slang version, **choose faithful** — completeness and correct roles beat ultra-tight slogans that lose meaning.
```

---

### `internalConsistencyInstructionLines` (`target-lang-instruction.ts`) — tam metin

```
SINGLE-RESPONSE INTERNAL CONSISTENCY (mandatory — you emit ONE JSON object; every field must agree):
- **Same story everywhere:** Any string that translates the SAME source words must use the **same lexical choice, sense, taboo level, and referent** (who/what is insulted, expletive vs intensifier, mess vs job, etc.). Do not output a polite or different-meaning gloss in `breakdown.parts[].segmentTranslations` while `translation` is vulgar, or the reverse.
- **Sentence mode:** After drafting the full-sentence `translation`, align each `originalSpan`'s `segmentTranslations` so that, read together, they **do not contradict** the main translation for that span (no "fool" in a chip if the main line says a profane exclamation, etc.). If you change your mind about a polysemous word, update **both** the top line and the affected parts.
- **Phrase mode:** `literalTranslation`, `idiomaticTranslation`, and `breakdown.parts[].segmentTranslations` must describe **one coherent reading** of the phrase — not two incompatible paraphrases.
- **Dictionary mode:** When a **parent sentence** is included in the prompt, `directTranslation`, `meaningExplanationTarget` (teaching prose), and `examples[].target` must reflect the **same context-supported sense**, and `senseAlternativesByPos` must be []. When **no** parent sentence is given, `directTranslation` + `udHeadCategory` are the **dominant** sense/POS, `meaningExplanationTarget` must be "", alternates live in `senseAlternativesByPos` (see dictionary prompt), and `examples` should chiefly illustrate the dominant sense.
- **Paragraph mode:** Only `translation` carries target prose — it must stay coherent from first clause to last (no mixed contradictory readings inside the same paragraph string).
- **Self-check before returning:** Scan for internal clashes (register up vs down, different insult type, omitted nuance in one field only). Fix clashes — never ship contradictory sibling strings.
```

**Eşleme (kelime dalı):** Yukarıdaki “Dictionary mode” maddesi hâlâ düz alan adlarını kullanır; birleşik yanıtta bunlar `word.semantics.directTranslation`, `word.semantics.explanationTarget`, `word.semantics.senseAlternativesByPos` ve baskın POS için `word.metadata.pos` altındadır (`udHeadCategory` yerine).

---

### `buildUnifiedTranslatePrompt` sabit gövdesi (`unified-translate.ts`)

Şekil blokları (`appendJsonShapeBlock`), `buildClassifyPromptBodyAfterShape`, `buildTypologyRulesLines`, `Learner TARGET…` satırı ve `target-lang-instruction` dizileri **hariç**, sabit sıra şöyledir (`src/lib/translate-prompts/unified-translate.ts`):

**`BASE_INSTRUCTIONS_LINES` (`parts/base-instructions.ts`):**

```
ROLE (word branch within unified JSON): You are the LingoFlow AI Universal Linguistic Processor for dictionary-sized selections.
You do not produce free prose outside JSON. Output ONLY one JSON object matching the response schema.
For content_type "word", you dissect the headword into the Universal Grammar Contract (grammarSchemaVersion 2): typology-first, UD coarse POS only, null for absent features — never invent placeholders like "N/A".
Identify metadata.typologyTag before filling morphology: AGGLUTINATIVE | FUSIONAL | ISOLATING | INTROFLEXIVE — choose by the SOURCE language's dominant morphological strategy for this lexeme.
Follow the CONTRACT PILLARS block later in this prompt (lemma integrity, atomic agglutinative parts, fusional completeness, introflexive semantic depth).
```

**Hemen ardından (her zaman):**

```
You are also a language-learning assistant. In ONE JSON object you MUST (1) classify the selection AND (2) when isValid is true, produce the full learner analysis in the nested branch matching content_type.
English instructions here; learner-facing strings follow the global TARGET-language rules below.
Return exactly ONE JSON object matching the schema. No markdown.
```

**Şemaların ardından** (`Nested shapes…` ve dört `appendJsonShapeBlock`), sınıflandırma gövdesi, `=== TYPOLOGY-SPECIFIC WORD RULES ===` bloğu, `=== CONTRACT PILLARS (word branch) ===`, boş satır, `=== Combined analysis rules ===` …

**Dal özetleri + hedef dil + `strict*` … `internal*’den sonra:**

```
Paragraph branch (`paragraph` key): full paragraph translation plus sentences[] slicing the ORIGINAL selection (UTF-16 indices; slices cover entire selection with no gaps). Same register as source.
Sentence branch (`sentence` key): translation + breakdown.parts MUST partition the Selected text exactly (full coverage, not sparse). fixedPhrases only for non-compositional idioms — else [].
Phrase branch (`phrase` key): literalTranslation + idiomaticTranslation + meta + breakdown; anti-stuttering rules apply.
Word branch (`word` key): grammarSchemaVersion 2 Universal Grammar Contract — lemma.term / metadata.pos / morphology / semantics / pronunciation; synonyms/antonyms/examples.source must match source_lang.
```

**`parentSentence` doluysa** — bağlam üç tırnakta +:

```
Word branch — semantics (critical):
- `semantics.directTranslation` = short lexical equivalent in TARGET for this sense from the parent sentence.
- `semantics.explanationTarget` = teaching prose (register, nuance) — NOT a second full translation.
- `semantics.senseAlternativesByPos` MUST be exactly [].
```

**`parentSentence` boşsa:**

```
Word branch — no parent sentence:
- `semantics.explanationTarget` MUST be exactly "".
- Use `semantics.senseAlternativesByPos` for alternate senses per POS — see grammar contract shape.
```

**Kapanış (her zaman):**

```
Fusional rows: morphology.inflections[].grammarNoteSource is always in the SOURCE metalanguage when present.

Sentence breakdown coverage (repeat): breakdown.parts must PARTITION the Selected text string with no gaps/overlaps; typical medium sentences need many parts; vulgar intensifiers stay with what they modify.

Phrase breakdown.tenseAndConjugation / prepositionsOrCases: substantive notes only — else "".

Consistency: After you choose source_lang, every source-side field (lemma.term, synonyms, examples.source, morphology.parts/morphology.inflections[].form) must match that language's script and vocabulary.
```

Ve sonunda **`HARD_CONSTRAINT_LINES`** (`parts/hard-constraint.ts`) — şema içi kalma, kelime dalında uyumsuz yuvalar için `null`, `metadata.pos` enum, UTF-16, kayıt sadakati.

---

### Yalnız tanımlı: `buildClassifyPrompt` (`classify.ts`) — üretimde tek başına çağrılmıyor

Tam metin:

```
You are a strict JSON classifier for a language-learning assistant.
Return exactly ONE JSON object matching the schema. No markdown.

[PROMPT_JSON_SHAPE_BANNER]
[CLASSIFY_JSON_SHAPE içeriği — tek satır blok; üstte UNIFIED ile aynı banner kalıbı]

[buildClassifyPromptBodyAfterShape ile aynı gövde]
```

`CLASSIFY_JSON_SHAPE`:

```
type ContentType = "paragraph" | "sentence" | "word" | "phrase";

interface Root {
  isValid: boolean;
  source_lang: string;       // ISO 639-1, two lowercase letters
  content_type: ContentType;
  isPrivate: boolean;
}
```
