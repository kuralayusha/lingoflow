# Çeviri prompt mimarisi ve beklenen çıktılar

Bu belge, projede **Gemini’ye giden metinlerin** nasıl kurulduğunu ve **hangi yapılandırılmış JSON’u** geri istediğimizi anlatır. Kod kaynağı: `src/lib/translate-prompts/` ve `POST /api/translate` içindeki tek üretim hattı.

---

## Özet: Üretimde kaç tür “AI çağrısı” var?

**Çeviri analizi için tek yol**: Oturum açılmış kullanıcı, önbellekten düşmediyse sunucu **bir kez** `model.generateContent` çağırır. Prompt **`buildUnifiedTranslatePrompt`** ile üretilir; yanıt şeması **`buildUnifiedTranslateResponseSchema`** ile Gemini’ye “structured output” olarak verilir (`responseMimeType: application/json`).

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
| 1 | Rol + dil | “You are a language-learning assistant…”, tek JSON nesnesi, markdown yok. |
| 2 | Kök şema özeti | `appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE)` — TypeScript-benzeri özet: `isValid`, `source_lang`, `content_type`, `isPrivate` + hangi dalların nested geleceği. |
| 3 | Dört dal şekli | Sırayla `PARAGRAPH_JSON_SHAPE`, `SENTENCE_JSON_SHAPE`, `PHRASE_JSON_SHAPE`, `DICTIONARY_JSON_SHAPE` — model hem sınıflandırma hem dal detayını **aynı şema ailesinde** görsün diye prompt metnine gömülür (`prompt-output-shapes.ts`). |
| 4 | **Sınıflandırma gövdesi** | `buildClassifyPromptBodyAfterShape` — **birebir kullanıcı seçimi** üç tırnak içinde: `Selected text: """ … """`. Ek olarak dil sıralaması, `isValid` kuralları, `content_type` tanımları, `isPrivate` politikası. |
| 5 | Birleşik analiz kuralları | `isValid === true` iken **tam olarak bir** dal anahtarı (`paragraph` \| `sentence` \| `phrase` \| `word`); diğerleri **omit**. `false` iken dört dal da omit. |
| 6 | Hedef dil | `Learner TARGET (UI) language: ISO … (Display name)` + `strictTargetLanguageInstructionLines` — öğrenciye dönük tüm metinlerin hedef dilde olması. |
| 7 | Kayıt sadakati | `registerFidelityInstructionLines` — küfür / ton / vulgerlık yumuşatılmaması; segment çevirileri ile üst çeviri uyumu. |
| 8 | İçerik tamlığı | `contentCompletenessInstructionLines` — cümlenin kuyruğunun düşürülmemesi (ör. “before…” ile biten şikayetler). |
| 9 | İç tutarlılık | `internalConsistencyInstructionLines` — tek JSON içinde alanların birbirini çürütmemesi. |
| 10 | Dal özetleri | Paragraf: çeviri + UTF-16 cümle dilimleri. Cümle: çeviri + UD breakdown partition. Öbek: literal / idiomatic / meta / breakdown. Kelime: tam sözlük satırı; kaynak tarafı `source_lang` ile uyumlu. |
| 11 | İsteğe bağlı **üst cümle** | İstemci `parentSentence` gönderdiyse: kelime için bağlam (ör. bank nehri vs banka); **kelime dalında** `directTranslation` vs `meaningExplanationTarget` ve `senseAlternativesByPos` kuralları buna göre değişir. Gönderilmediyse kelime dalı “parent yok” kurallarına geçer. |

### Modele **dinamik olarak enjekte edilen** veriler

- **`selectedText`**: Kullanıcının seçtiği metin — promptta **aynen** (trim edilmiş body alanı).
- **`targetLangCode` / `targetLangName`**: Hedef dil (ISO + görünen ad).
- **`sourceLangRanking`**: `translate_profile_stats` kaynaklı yüzde sıralı dil listesi JSON olarak — **eş sesli / karışık yazım** için tie-breaker (birinci dil “en sık”).
- **`preferredSourceLang`**: Profilde sabit kaynak dil varsa **zorunlu blok**: Latin metinde `source_lang` genelde bu kod olmalı; Kiril/Arapça/CJK vb. için route zaten kilidi gevşetir (`selectionAllowsProfileLock` ile uyumlu talimatlar).
- **`parentSentence`**: Varsa kelime dallanması için bağlam paragrafı — yine **aynen** string olarak eklenir.

Bu sayede “AI’ya birebir ne gidiyor?” sorusunun cevabı: **sabit İngilizce talimat blokları + şema özetleri + kullanıcı metni + JSON istatistikleri + opsiyonel üst cümle**.

---

## Gemini’den ne istiyoruz? (çıktı şeması)

`buildUnifiedTranslateResponseSchema()` kökte `buildClassifyResponseSchema` alanlarını birleştirir ve köke dört dal için tam **nested schema** ekler (`paragraph`, `sentence`, `phrase`, `word` — her biri ilgili `build*ResponseSchema`).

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
| **word** | Tam sözlük satırı: telaffuz kuralı, UD başlık kategorisi, `directTranslation`, isteğe bağlı `meaningExplanationTarget` veya `senseAlternativesByPos`, lemma, çekimler, eş/zıt, örnek çiftleri, yanlış arkadaş uyarısı (`dictionary-word.ts` şeması detaylı field açıklamalarıyla). |

### `isValid === false` ise

Dal anahtarları hiç gelmemeli. Route bunu **422** ile kullanıcıya “anlamlı seçim değil” mesajına çevirir.

---

## Prompt ile çıktının tutarlılığı

- **Şema**: Gemini `responseSchema` ile kısıtlanır; parse sonrası kod `normalize*` ve `is*Payload` ile tekrar doğrular (ör. paragraf indeksleri `validateParagraphAgainstOriginal`).
- **Kaynak dil kilidi**: Modelden gelen `source_lang` rozette gösterilir; veritabanına yazılan kaynak dil `resolveSourceLangForStorage` ile birleştirilir (ASCII tek Latin token vs profil tercihi — `route.ts`).
- **Analiz içeriği**: `extractAnalysisNested` ile kök JSON’dan doğru dal çekilir; kelime için ek olarak `dictionaryPayloadToLearnerAnalysis` ile önbellek şekline dönüşüm yapılır.

---

## Hızlı dosya haritası

| Dosya | Rol |
| --- | --- |
| `unified-translate.ts` | Birleşik prompt metni + kök şema birleştirme + nested çıkarım |
| `classify.ts` | Sınıflandırma gövdesi (`buildClassifyPromptBodyAfterShape`), kök classify şeması |
| `prompt-output-shapes.ts` | Prompt içine yapıştırılan TypeScript-benzeri şekil metinleri |
| `paragraph.ts` / `sentence.ts` / `phrase.ts` / `dictionary-word.ts` | Her dal için Gemini **JSON Schema** (`build*ResponseSchema`) |
| `target-lang-instruction.ts` | Hedef dil, ton sadakati, tamlık, iç tutarlılık — ortak İngilizce kurallar |
| `types.ts` | TypeScript tipleri (payload’lar) |
| `src/app/api/translate/route.ts` | Model adı (`GEMINI_MODEL`), tek `generateJsonOnce` çağrısı |

---

## Bakım notu

Yeni bir dal veya alan eklerken sırayla güncellenmesi gerekenler: ilgili `*_JSON_SHAPE` metni (prompt okunabilirliği), `build*ResponseSchema` (Gerçek şema), sunucudaki normalizasyon ve doğrulama (`normalize*` / `is*Payload`), istemci tipleri. Bu belge davranışı özetler; tek doğruluk kaynağı her zaman kod ve şema dosyalarıdır.

---

## Ek: Şu an üretimde kullanılan prompt metinleri (koddan birebir)

Aşağıdaki metinler `src/lib/translate-prompts/` içeriğinin **aynısıdır**; yalnızca şablon genişletmesi yapılmıştır: `prompt-output-shapes.ts` içinde `type UdType = ${UD_UNION}` ifadesi, `ALLOWED_UD_TYPES.join(" | ")` ile aynı olan şu birleşime çevrilmiştir:

`NOUN | VERB | ADJ | ADV | PRON | DET | ADP | AUX | CONJ | SCONJ | PART | PUNCT | SYM | X`

**Birleşim** (`unified-translate.ts` → `buildUnifiedTranslatePrompt` → `.join("\n")`): önce giriş cümleleri, sonra `appendJsonShapeBlock(UNIFIED_TRANSLATE_ROOT_SHAPE)`, ardından `Nested shapes` satırı ve dört dal şekli (her biri kendi `appendJsonShapeBlock` ile), boş satır, `=== Classification...` + `buildClassifyPromptBodyAfterShape` (yukarıdaki tüm sınıflandırma metni), `=== Combined analysis rules ===` ve hedef dil / talimat dizileri, en sonda paragraf cümleleri + isteğe bağlı `parent` / kelime varyantı + kapanış cümleleri.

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
  word?: { pronunciationRule: string; udHeadCategory: string; directTranslation: string; /* … full dictionary row … */ };
}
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

### `DICTIONARY_JSON_SHAPE` (`prompt-output-shapes.ts`, `UdType` genişletilmiş)

```
type UdType = NOUN | VERB | ADJ | ADV | PRON | DET | ADP | AUX | CONJ | SCONJ | PART | PUNCT | SYM | X;

interface Inflection {
  form: string;               // SOURCE: natural surface including articles/clitics/helpers if needed for that pattern
  glossInTarget: string;      // TARGET only: dominant lexical gloss of that form row — no parentheses, no context-only senses
  grammarNoteSource: string; // SOURCE only: tense/mood name etc.; add regular/irregular if conventional in that language; empty string if none
}

interface ExamplePair {
  source: string;
  target: string;            // same register as source (including profanity)
}

interface SenseAlternativesSection {
  pos: UdType;               // part of speech for this bucket in SOURCE (same codes as udHeadCategory)
  glossesInTarget: string[]; // TARGET: each item one short gloss on its own UI line; see dictionary prompt ordering rules
}

interface Root {
  pronunciationRule: string;
  udHeadCategory: UdType;
  directTranslation: string;   // TARGET: one short lexical gloss (dictionary head line) — primary equivalent for this sense, not a full definition
  meaningExplanationTarget: string;  // TARGET: with parent sentence — teaching prose. With NO parent — "" (empty); use senseAlternativesByPos instead
  senseAlternativesByPos: SenseAlternativesSection[];  // NO parent: grouped alternate senses by POS. With parent: []
  isLemmaSurface: boolean;
  lemma: string;
  inflections: Inflection[];
  synonyms: string[];          // SOURCE: near-synonyms (close meanings), max 5
  antonyms: string[];
  examples: ExamplePair[];
  falseFriendsWarning: string;  // "" if none
}
```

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
Every explanation, gloss, translation line, warning, meta note, dictionary inflection `glossInTarget`, per-span segment translation, and fixed-phrase gloss meant for the learner MUST be written ONLY in TARGET_LANG_NAME. (Dictionary `grammarNoteSource` is an exception: it stays in the SOURCE language — see dictionary prompt.)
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

*(Not: Dosyada `registerFidelityInstructionLines` dizisinin ilk elemanı boş string; birleştirilmiş promptta `\n\n` ile ayrılmış görünür.)*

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

---

### `buildUnifiedTranslatePrompt` sabit gövdesi (`unified-translate.ts`)

Aşağısı, şekil blokları ve sınıflandırma gövdesi **hariç** tutulduğunda birleşen sabit sıra — araya `appendJsonShapeBlock(...)` çıktıları ve `buildClassifyPromptBodyAfterShape` eklenir; sonunda `Learner TARGET (UI) language: ISO ${targetLangCode} (${targetLangName}).` satırı ve `target-lang-instruction` dizileri gelir.

```
You are a language-learning assistant. In ONE JSON object you MUST (1) classify the selection AND (2) when isValid is true, produce the full learner analysis in the nested branch matching content_type.
English instructions here; learner-facing strings follow the global TARGET-language rules below.
Return exactly ONE JSON object matching the schema. No markdown.

Nested shapes (embed under the matching key only):

=== Classification + selection (same tasks as below) ===

=== Combined analysis rules ===
When isValid is TRUE:
- Include exactly ONE of: `paragraph`, `sentence`, `phrase`, `word` — the key MUST equal content_type.
- Omit the other three branch keys entirely (no empty objects, no null).
- Apply shared TARGET-language and register rules once — below.
When isValid is FALSE:
- Omit `paragraph`, `sentence`, `phrase`, and `word` entirely.

Learner TARGET (UI) language: ISO TARGET_LANG_CODE (TARGET_LANG_NAME).
```

Ardından: `strictTargetLanguageInstructionLines` + `registerFidelityInstructionLines` + `contentCompletenessInstructionLines` + `internalConsistencyInstructionLines` (her biri kendi içinde `\n` ile birleştirilir; `join("\n")` ile tek stringe dönüşür).

```
Paragraph branch (`paragraph` key): full paragraph translation plus sentences[] slicing the ORIGINAL selection (UTF-16 indices; slices cover entire selection with no gaps). Same register as source.
Sentence branch (`sentence` key): translation + breakdown.parts MUST partition the Selected text exactly (full coverage, not sparse). fixedPhrases only for non-compositional idioms — else [].
Phrase branch (`phrase` key): literalTranslation + idiomaticTranslation + meta + breakdown; anti-stuttering rules apply.
Word branch (`word` key): full dictionary row; lemma/synonyms/examples.source must match the true SOURCE language you inferred (source_lang).
```

**`parentSentence` doluysa ek blok:**

```
Parent sentence (for word branch disambiguation only — e.g. bank river vs bank money):
"""
PARENT_SENTENCE
"""

Word branch — directTranslation vs meaningExplanationTarget (critical):
- `directTranslation` = short lexical equivalent in TARGET for this headword in the sense supported by the parent sentence.
- `meaningExplanationTarget` = teaching prose (register, nuance) — NOT a second full translation.
- `senseAlternativesByPos` MUST be exactly [].

```

**`parentSentence` boşsa kelime varyantı:**

```
Word branch — no parent sentence:
- `meaningExplanationTarget` MUST be exactly "".
- Use `senseAlternativesByPos` for alternate senses per POS — see dictionary shape.

```

**Her iki durumda devam:**

```
Dictionary-only exception: inflections[].grammarNoteSource is always in the SOURCE metalanguage.

Sentence breakdown coverage (repeat): breakdown.parts must PARTITION the Selected text string with no gaps/overlaps; typical medium sentences need many parts; vulgar intensifiers stay with what they modify.

Phrase breakdown.tenseAndConjugation / prepositionsOrCases: substantive notes only — else "".

Consistency: After you choose source_lang, every source-side field (lemma, synonyms, examples.source, inflections.form) must match that language's script and vocabulary.
```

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
