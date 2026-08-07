# Page translate (extension)

Tüm web sayfasını **yalnızca çeviri** ile dönüştüren MVP. Breakdown, morphology ve multi-agent skill’ler kullanılmaz.

YouTube öğrenme altyazısı ayrı bir özelliktir: [YOUTUBE_SUBTITLES.md](./YOUTUBE_SUBTITLES.md) (`Alt+Shift+Y` / Subtitles). Aynı `/api/translate-page` cache’ini kullanır ama DOM page-translate ile karışmaz.

## Kısayol

| Komut | Varsayılan | Chrome’da değiştirme |
| --- | --- | --- |
| `translate-page` | **Alt+Shift+P** (Mac/Windows) | `chrome://extensions/shortcuts` |
| `translate-selection` | Alt+Shift+T | aynı sayfa |

İkinci kez **Alt+Shift+P** (veya sayfa badge **Cancel**) çalışan işi iptal eder.

## Davranış

1. Content script görünür metin bloklarını toplar (`p`, `h1–h6`, `li`, `td/th`, `figcaption`, `blockquote`, …).
2. `script` / `style` / `nav` / uzantı UI / zaten çevrilmiş segmentler atlanır.
3. Metin basit bir cümle ayırıcıyla bölünür; en fazla ~120 cümle / sayfa.
4. Cümleler batch halinde (`8`) **3 paralel** istek ile `POST /api/translate-page` çağrılır.
5. DOM’da her cümle `span[data-lf-page-seg]` ile sarılır; `data-lf-original` + `data-lf-translation` tutulur.
6. Varsayılan görünür metin **çeviri**; sağ alt floating control ile orijinal ↔ çeviri değiştirilir.

## Floating control (sağ alt, shadow DOM)

Sayfa çevirisi bittikten (veya kısmi cancel sonrası segment varken) progress badge yerine panel kalır:

| Kontrol | Varsayılan | Davranış |
| --- | --- | --- |
| **Show original / Show translation** | translation görünür | Görünür metni `original` ↔ `translation` değiştirir |
| **Hover tip: on / off** | **on** | Kapalıysa custom tip yok (native `title` yok) |

### Hover tip içeriği (açıkken)

| Görünür mod | Tip etiketi | Tip metni |
| --- | --- | --- |
| `translation` | Original | kaynak cümle |
| `original` | Translation | hedef dil çevirisi |

Toggle state **sayfa oturumuna** aittir (reload sıfırlar). Reload sonrası DOM segmentleri de gider; tekrar Alt+Shift+P ile sunucu cache’inden hızlıca yeniden uygulanır.

## Kalıcı cache (`translate_page_segments`)

Migration: `supabase/migrations/025_translate_page_segments.sql`

| Alan | Rol |
| --- | --- |
| `segment_hash` | SHA-256(NFKC normalize + whitespace collapse) — **yalnızca kaynak cümle** |
| `target_lang` | Hedef dil |
| `source_text` / `translation` | Metinler |
| `source_lang` | Opsiyonel |
| `page_url_hash` | Opsiyonel (origin+pathname; analytics; unique değil) |

**Unique:** `(segment_hash, target_lang)` — aynı cümle farklı sayfada / farklı kullanıcıda cache hit.

Yazma: service role (admin client). Okuma: authenticated select (RLS), API pratikte admin ile batch lookup.

### API cache akışı

`POST /api/translate-page`:

1. Her cümle için `pageSegmentHash` hesapla.
2. Admin client ile batch lookup (`segment_hash` + `target_lang`).
3. **Hepsi hit** → Gemini yok; `{ translations, cache: { hits, misses: 0 } }`.
4. **Miss’ler** → yalnızca miss cümleleri Gemini’ye; sonuçları orijinal sıraya yerleştir.
5. Miss sonuçlarını `upsert` (on conflict `segment_hash,target_lang`).
6. Token log yalnızca gerçek Gemini çağrısında.

Extension batch API aynı; cache sunucu tarafında şeffaf.

İsteğe bağlı body: `pageUrl` → `page_url_hash` (telemetry).

## API

`POST /api/translate-page`

```json
{
  "sentences": ["Hello world.", "How are you?"],
  "targetLang": "tr",
  "sourceLang": "en",
  "pageUrl": "https://example.com/article"
}
```

`targetLang` / `sourceLang` / `pageUrl` isteğe bağlı; yoksa profil / ayarlardan çözülür.

```json
{
  "ok": true,
  "translations": ["Merhaba dünya.", "Nasılsın?"],
  "targetLang": "tr",
  "sourceLang": "en",
  "cache": { "hits": 1, "misses": 1 }
}
```

Limits (MVP): max 20 cümle / istek, 800 karakter / cümle, 12k toplam karakter. Auth: mevcut cookie / bearer (`resolveRequestAuth`). Token log: `api_path=/api/translate-page`, `kind=sentence`.

Bu endpoint **unified / multi-agent** yollarından ayrıdır.

## Progress / iptal

- Çalışırken sağ alt badge: `Page translate: 12/40` + Cancel
- Bitince / kısmi uygulamada: floating control (view + hover tip)
- Progress yalnızca sayfada (sidepanel’de progress banner yok)
- Kısmi batch hatalarında kalan cümleler orijinal bırakılarak devam edilir

## Dosyalar

- `src/app/api/translate-page/route.ts`
- `src/lib/translate-page/prompt.ts`
- `src/lib/translate-page/cache.ts`
- `supabase/migrations/025_translate_page_segments.sql`
- `src/extension/page-translate.ts`
- `src/extension/content.ts` / `background.ts` / `sidepanel.*` / `manifest.json`
- `src/lib/extension-ui.ts` (EN defaults)

## Bilinen kısıtlar

- Blok içindeki link / inline markup kaybolabilir (metin `replaceChildren` ile span’lere yazılır).
- Cümle ayırıcı NLP değil; kısaltmalar (`Mr.`, `U.S.`) yanlış bölünebilir.
- `chrome-extension://` / PDF / bazı kısıtlı sayfalarda content script yok.
- Reload DOM’u sıfırlar; undo yok — yeniden çeviride sunucu cache hit beklenir.
- Extension UI DB (`extension_ui`) seed’i yoksa İngilizce default’lar kullanılır.
- Cache miss path’inde Gemini hata verirse tüm batch fail (kısmi hit’ler client’a dönmez — batch null).

## Test

1. Migration `025_translate_page_segments` uygula.
2. `npm run build:extension` → `public/extension` yükle (veya reload).
3. Web uygulamasında oturum aç (aynı tarayıcı).
4. Makale sayfasında **Alt+Shift+P** → progress → floating control.
5. **Show original** → metin kaynak dil; hover tipte **Translation**.
6. **Show translation** → çeviri; hover tipte **Original**.
7. **Hover tip: off** → tip yok.
8. Aynı sayfayı (veya aynı cümleleri) başka kullanıcı / ikinci istekte çevir → API `cache.hits` / Gemini atlanır.
9. Cancel veya ikinci kısayol ile iptali dene.
