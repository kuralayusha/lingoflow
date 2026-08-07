# Multi-agent çeviri (chef + skills)

Feature-flag’li alternatif yol: tek uzun unified system prompt yerine **şef (chef)** sınıflandırır ve skill listesi döner; skill’ler **paralel** Gemini çağrılarıyla çalışır; sonuçlar mevcut `/api/translate` / `/api/translate-photo` envelope’una aggregate edilir.

Varsayılan canlı yol hâlâ **unified**’dır. Bu doküman yalnızca `TRANSLATE_MULTI_AGENT` açıkken geçerlidir.

İlgili section alanları: [CEVIRI_SECTIONLARI.md](./CEVIRI_SECTIONLARI.md). Prompt mimarisi: [PROMPTLAR_REHBERI.md](./PROMPTLAR_REHBERI.md).

---

## Flag nasıl açılır?

```bash
TRANSLATE_MULTI_AGENT=1
# veya
TRANSLATE_MULTI_AGENT=true
```

Kapalı / tanımsız → mevcut `buildUnifiedTranslate*` / photo unified tek çağrı yolu.

Kod: `src/lib/translate-multi-agent/flag.ts` → `isTranslateMultiAgentEnabled()`.

Aynı flag hem text (`/api/translate`) hem photo (`/api/translate-photo`) için geçerlidir.

---

## Akış (text)

1. Fingerprint / legacy word cache (değişmedi) — hit ise Gemini yok.
2. **Chef** (`ma_chef` cache): sınıflandırma + `skills[]`.
3. NDJSON: `phase: "classified"` **şef biter bitmez** (skills’ten önce) — `skills` + `pipeline: "multi_agent"`.
4. Skill’ler `Promise.all` ile paralel; her biri bitince NDJSON `phase: "skill_partial"`.
5. Aggregate → aynı persistence (`insertParagraph…` / word bridge vb.).
6. Token + maliyet: tüm çağrıların usage toplamı.

Kod girişi: `src/app/api/translate/route.ts` → `runMultiAgentTranslate`.

---

## Akış (photo)

1. **Photo chef** (`ma_photo_chef`): görsel → `extractedSourceText` + classify + `skills[]`.
2. NDJSON `classified` (extractedText + skills) — skills’ten önce.
3. Skill’ler **çıkarılan metin** üzerinde çalışır (text skill prompt’ları reuse; görsel skill’lere gitmez).
4. Aggregate + persistence text path ile aynı; yanıtta `extractedText` korunur.
5. Logging: `pipeline=multi_agent` / event `translate_multi_agent_photo`; `api_path` = `/api/translate-photo?pipeline=multi_agent`.

Kod: `runMultiAgentTranslatePhoto` → `src/app/api/translate-photo/route.ts`.

Flag kapalıyken photo unified yolu bozulmaz.

---

## Skill registry (sabit id’ler)

| Skill id | Ne üretir | content_type |
| --- | --- | --- |
| `translate` | Ana çeviri alanları | paragraph / sentence / phrase |
| `breakdown` | UD partition `parts[]` | sentence / phrase |
| `fixed_phrases` | `fixedPhrases[]` | sentence |
| `phrase_meta` | `meta` + tense / prep | phrase |
| `word_semantics` | typology, lemma, semantics, false-friends | word |
| `word_morphology` | `morphology` bloğu | word |
| `word_lexicon` | IPA, syn/ant, examples, collocations | word |

İzin matrisi (`SKILLS_BY_CONTENT_TYPE`):

| content_type | Varsayılan skills |
| --- | --- |
| paragraph | `translate` |
| sentence | `translate`, `breakdown`, `fixed_phrases` |
| phrase | `translate`, `breakdown`, `phrase_meta` |
| word | `word_semantics`, `word_morphology`, `word_lexicon` |

Şef bilmediği id dönerse sunucu filtreler; boş liste → varsayılanlar. `translate` / `word_semantics` zorunlu çekirdek olarak enjekte edilir.

UI section eşlemesi: `src/lib/translate-multi-agent/ui-sections.ts` (`expectedUiSectionsForSkills`).

---

## Chef sözleşmesi

**Text çıktı JSON:**

```json
{
  "isValid": true,
  "source_lang": "en",
  "content_type": "sentence",
  "isPrivate": false,
  "skills": ["translate", "breakdown", "fixed_phrases"]
}
```

**Photo çıktı** aynı alanlar + zorunlu `extractedSourceText` (OCR/verbatim).

- Statik: `buildChefStaticInstruction` / `buildPhotoChefStaticInstruction` (cache’lenir).
- Dinamik: ranking / preferred source.
- `isValid: false` → skills `[]` (photo’da ayrıca boş extract → `no_text_in_image` / 422).

---

## Prompt cache

Unified ile aynı Gemini explicit context cache tablosu: `translate_gemini_context_cache`.

Anahtar: `(model, mode, target_lang, prompt_version)`

| mode | Ne |
| --- | --- |
| `text` / `photo` | Unified (eski) |
| `ma_chef` | Text şef static |
| `ma_photo_chef` | Photo şef static (OCR + classify) |
| `ma_<skillId>` | Her skill static |

Prompt sürümü: `MULTI_AGENT_PROMPT_VERSION` (`src/lib/translate-multi-agent/version.ts`).

Migration: `024_gemini_context_cache_multi_agent_modes.sql` (`mode` için `ma_%` izni).

Kapatmak: `GEMINI_CONTEXT_CACHE_DISABLE=1`.

---

## Cost / token logging

1. **Console:** `logAiUsageTotals` (toplam input/output/cached).
2. **DB:** `insertAiTokenConsumption` —
   - text: `/api/translate?pipeline=multi_agent`
   - photo: `/api/translate-photo?pipeline=multi_agent`
3. **Structured:** `event: "translate_multi_agent"` / `"translate_multi_agent_photo"`.
4. **Agent / UI section:** orchestrator `console.info` — chef plan + skill_start/result + `agents:` özeti (`src/lib/translate-multi-agent/log.ts`; section etiketleri `ui-sections.ts`).

---

## NDJSON

`Accept: application/x-ndjson` ile:

1. `{ phase: "classified", kind, sourceLang, targetLang, skills, pipeline: "multi_agent", extractedText? }` — **şef sonrası, skills öncesi**
2. Sıfır+ `{ phase: "skill_partial", skill, skillOk, data?, pipeline: "multi_agent" }`
3. Son satır: tam başarı gövdesi (`pipeline: "multi_agent"`) veya hata + `_httpStatus`

### Extension UI

- Progressive skeleton **yok**: Analyze → klasik hero loading (`source-hero--loading`); final başarı gövdesi gelince `render-translate-html` ile tek seferde render (unified path ile aynı).
- `classified` NDJSON: yalnızca meta rozet (ve photo’da `extractedText` → loading hero metni); skeleton / progressive host mount edilmez.
- `skill_partial` NDJSON: extension ignore eder (API’de kalır; zararsız).
- Kaynak: `src/extension/background.ts` (NDJSON), `sidepanel.ts` / `render-translate-html.ts`.
- `ui-sections.ts` yalnızca server log (agent→section) için kullanılır.

**Not (401 content-tab):** SW çerezsiz 401 olunca content-tab tüm NDJSON’u bir kerede döner; extension yine final satırı bekler.

---

## Dosyalar

| Yol | Rol |
| --- | --- |
| `src/lib/translate-multi-agent/*` | Flag, skills, chef (+ photo), prompts, generate, aggregate, orchestrator, ui-sections, log |
| `src/lib/gemini-context-cache.ts` | `ma_*` + custom `systemInstruction` |
| `src/app/api/translate/route.ts` | Text flag dallanması |
| `src/app/api/translate-photo/route.ts` | Photo flag dallanması |
| `src/extension/*` | Klasik loading + final envelope render (progressive skeleton yok) |
| `supabase/migrations/024_…sql` | mode check |

---

## Bilinen kısıtlar / sonraki adımlar

- Skill prompt’ları unified’dan kısa; kalite farkı olabilir — A/B ölç.
- Soft-fail: `breakdown` / lexicon düşerse boş default; `translate` / `word_semantics` yoksa 502.
- Chef + N skill = N+1 round-trip (photo’da photo_chef + N); paralel skill’ler latency’yi kısmen telafi eder.
- Content-tab 401 köprüsü tüm NDJSON’u bir kerede alır; UI yine final dump’ı bekler.
