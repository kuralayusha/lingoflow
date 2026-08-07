# YouTube learning subtitles (extension)

YouTube watch sayfasında **öğrenme altyazısı**: main satır + opsiyonel secondary; kelime hover gloss.

Page translate ile **aynı değil** — ayrı feature (`youtube-subtitles.ts`). Cue çevirisi cache’li `POST /api/translate-page` (segment); **tüm video cue seti** ayrıca `POST /api/translate-youtube-subs` ile saklanır. Bkz. [PAGE_TRANSLATE.md](./PAGE_TRANSLATE.md).

## Kullanıcı profili (yalnızca default)

Extension settings:

| Ayar | Rol |
| --- | --- |
| Default source language | Modal **önerisi** (study) — zorunlu değil |
| Default target language | Modal **önerisi** (native / gloss fallback) |

Study ayarı yoksa özellik yine açılır; track + main/secondary kullanıcı modalda seçer.

## Tetikleyici

| Yol | Varsayılan |
| --- | --- |
| Kısayol `youtube-subtitles` | **Alt+Shift+Y** (`chrome://extensions/shortcuts`) |
| Sağ alt floating **Subtitles** butonu | Yalnızca YouTube `/watch` |

Aktifken kısayol / ikinci tetik → temizle. Çalışırken ikinci tetik → iptal.

## Modal (her oturum)

```
YouTube /watch?
  hayır → "Open a YouTube watch page first"
  evet → caption track keşfi
    track yok → "No captions found"
    track var → modal:
      1) Caption track (kaynak)
      2) Main line: Original (source) | Translate to… (dil)
      3) Secondary: Off | Original | Translate to… (Main seçilince)
      Start → cues çek → video cache lookup → (MISS ise AI) → overlay
```

**Örnek:** TR altyazılı video → Main=`de` (AI), Secondary=`Original` (TR). Secondary için ikinci AI yok.

Varsayılan öneri:
- Track study dilindeyse → Main=Original, Secondary=native (AI)
- Değilse → Main=study (AI), Secondary=Original

Manuel (non-ASR) track, aynı dilde ASR’dan önce tercih edilir. Track yoksa `en` (manuel > ASR) → ilk manuel → ilk track.

## Gösterim

- **Main** (**sarı** `#facc15`): seçilen satır — Shadow DOM overlay; font-size native YouTube caption’a yaklaşır
- **Secondary** (biraz daha küçük ≈ %78, mavi `#93c5fd`): opsiyonel ikinci satır
- Overlay: `#movie_player` içinde host + open shadow root (YouTube CSS izolasyonu)
- Native HTML `title` **kullanılmaz**
- **Font-size match:** `.ytp-caption-segment` / `.captions-text` (vb.) computed `font-size` → `--lf-yt-main-fs` / `--lf-yt-sec-fs`. Cue arası boş frame’lerde son font cache’lenir. Okunamazsa (CC kapalı): player yüksekliğine göre fallback (`~4.5%`, 18–48px)
- **Konum:** chrome-bottom / `ytp-autohide` bottom offset (0.1.7); native caption window’a `left`/`width`/`bottom` kilidi yok — YouTube kendi CC’sini göstermeye devam eder

## Floating kontrol paneli

| Kontrol | Varsayılan |
| --- | --- |
| Main line on/off | on |
| Secondary on/off | on (secondary Off seçildiyse boş) |
| Word gloss on/off | on |
| Clear | overlay + panel temizler |

**Fullscreen:** `document.fullscreenElement` / `fullscreenchange` ve player’daki `ytp-fullscreen` (vb.) ile tespit; büyük ekranda sağ alt kontrol paneli **gizlenir**, çıkınca tekrar görünür. Overlay altyazıları fullscreen’de de kalır.

Progress yalnızca sayfa badge’inde (sidepanel yok).

## Kelime gloss

Main satırındaki kelimeye hover:

1. Session `Map` cache (`mainLang|glossTarget|word`)
2. Miss → `PAGE_TRANSLATE_BATCH` tek kelime (`sourceLang=main`, `targetLang=glossTarget`) → sunucu `translate_page_segments`
3. Custom tip (label + gloss); **başarısızsa kısa hata**, sonsuz `…` yok
4. Log: `[youtube_subs] gloss_hit|gloss_miss|gloss_ok|gloss_fail|gloss_stale|…`

Gloss hedefi:
- Secondary=`lang` → o dil
- Secondary=`original` → track dili
- Secondary=`off` → settings native (fallback `en`)

Cümle hover yok. Tokenizasyon: whitespace split; gloss isteğinde uç noktalama temizlenir.

### Gloss bug (kök neden + fix)

**Kök neden:** Loading tip `…` gösterildikten sonra async gloss tamamlanınca `tipActiveWord !== span` (cue repaint / race) veya SW/fetch asılı kalınca **callback hiç güncellemiyordu** — tip `…`’de takılı kalıyordu. Fail/timeout için de ayrı UI yoktu.

**Fix:** `glossReqSeq` + `isConnected` kontrolü; timeout; fail’de kırmızı kısa hata; ellipsis-only çeviriyi geçersiz say; `[youtube_subs] gloss_*` logları.

## Video-level DB cache

Migration: `supabase/migrations/026_translate_youtube_cue_sets.sql`

| Alan | Rol |
| --- | --- |
| `video_id` | YouTube video id |
| `source_track_key` | `lang\|kind` (asr/manual) |
| `source_track_lang` | Track dili |
| `main_mode` / `main_lang` | `original` \| `lang` + dil |
| `secondary_mode` / `secondary_lang` | `off` \| `original` \| `lang` (+ dil; off’ta `''`) |
| `source_cues_hash` | SHA-256(normalize start\|dur\|text satırları) — track içeriği değişince invalidate |
| `payload` | `{ cues: [{ startMs, endMs, main, secondary }] }` |

**Unique:** `(video_id, source_track_key, main_mode, main_lang, secondary_mode, secondary_lang, source_cues_hash)`

RLS: authenticated select; write service_role (page segments ile aynı pattern).

### API

`POST /api/translate-youtube-subs`

- `op: "lookup"` + `sourceCues` → HIT ise cues; MISS ise `sourceCuesHash`
- `op: "upsert"` + `cues` (+ hash veya sourceCues)

Extension Start: lookup → **HIT** Gemini atlanır → overlay; **MISS** → translate-page batch(ler) → upsert.

Log: `[youtube_subs] cache HIT/MISS video_id=…` (API + background + content).

Segment-level `translate_page_segments` gloss / partial için **kalır**.

## Caption alma (pragmatik)

1. **Öncelik:** Innertube `youtubei/v1/player` ile **ANDROID** client (WEB `baseUrl` + timedtext sıkça **200 + boş body** / PoToken ister).
2. Fallback: sayfa `ytInitialPlayerResponse` / watch HTML parse → `captionTracks[]`
3. Track `baseUrl` → `fmt=srv3` (veya `json3`) — `URLSearchParams` ile yeniden encode **edilmez** (imza bozulmasın).
4. Body parse: JSON3 `events[].segs[].utf8` **veya** XML `<p t d>` (ANDROID çoğunlukla XML döner).
5. Content `fetch` fail olursa background `YOUTUBE_TIMEDTEXT_FETCH` fallback.

**Kırılganlık:** YouTube client / imza değişirse Innertube veya timedtext yine kırılabilir. Fail mode: badge’de **neden** + konsolda `[youtube_subs]`.

SPA: `yt-navigate-finish` + href poll → state temizlenir, launch butonu yenilenir.

## Troubleshooting — badge “failed” / hata

1. YouTube sekmesinde DevTools → Console.
2. Filtre: `[youtube_subs]` (content + service worker / background).
3. Tipik olaylar:
   - `timedtext_empty_body` — WEB track, PoToken’suz boş yanıt (ANDROID path’e düşmeli)
   - `timedtext_http_error` — status + URL + body snippet
   - `innertube_http` / `innertube_fetch_error` — player keşfi
   - `translate_batch_failed` — `/api/translate-page` (auth 401 vb.)
   - `cache HIT/MISS` — video cue-set cache
   - `gloss_fail` / `gloss_stale` — kelime gloss
4. Extension service worker: `chrome://extensions` → LingoFlow → “Service worker” → Inspect.
5. Host permissions: `*://www.youtube.com/*`, `*://m.youtube.com/*`, `<all_urls>`.

## API / auth

- Batch: extension session (`PAGE_TRANSLATE_BATCH` → `/api/translate-page`)
- Video cache: `YOUTUBE_SUBS_CACHE` → `/api/translate-youtube-subs`
- Mesajda `targetLang` / `sourceLang` override
- Max ~400 cue / video (MVP)

## Dosyalar

- `src/extension/youtube-subtitles.ts`
- `src/extension/content.ts` / `background.ts` / `manifest.json`
- `src/app/api/translate-youtube-subs/route.ts`
- `src/lib/translate-youtube-subs/cache.ts`
- `supabase/migrations/026_translate_youtube_cue_sets.sql`
- `src/lib/extension-ui.ts` (`ytSubs*` keys)
- `docs/YOUTUBE_SUBTITLES.md` (bu dosya)

## Bilinen kısıtlar

- Yalnızca YouTube watch; Netflix / diğer OTT yok.
- Multi-agent / breakdown yok.
- Caption keşfi YouTube DOM/API’ye bağlı; kırılgan.
- Cue süresi eksikse ~2.5s varsayılır; üst üste binen cue’larda ilk eşleşen gösterilir.
- Kelime gloss indekssiz (tek kelime çeviri); idiyomatik ifadeler zayıf kalabilir.
- Overlay açıkken YouTube’un kendi CC’si CSS ile gizlenir; Clear sonrası geri gelir.
- Reload / video değişince overlay gider.
- Video cache için migration `026` uygulanmış olmalı.

## Test checklist

1. Extension settings: source/target (opsiyonel default).
2. `npm run build:extension` → uzantıyı reload; migration 026 apply.
3. Watch sayfası → **Subtitles** / Alt+Shift+Y → modal: track + Main + Secondary.
4. TR track → Main=DE, Secondary=Original → tek AI batch; overlay üst DE / alt TR; opak siyah pill.
5. Aynı config ile ikinci Start → console `cache HIT` (Gemini yok).
6. Config değiştir (secondary Off) → `cache MISS` + yeni set.
7. Main kelime hover → native/secondary gloss; ikinci hover cache; fail’de hata (sonsuz `…` yok).
8. Floating: main/secondary/gloss toggle + Clear.
9. Fullscreen → kontrol paneli kaybolur; çıkınca geri gelir. Native CC açıksa overlay font boyutu beyaz YouTube altyazısına yakın olmalı; konum chrome offset ile (native CC gizlenmez).
10. Main satır sarı, secondary mavi; Clear → overlay kalkar (YouTube CC zaten görünür kalır).
11. CC’siz video → “No captions found”.
12. Progress Cancel / ikinci kısayol ile iptal.
13. Watch → başka videoya SPA geçiş → temiz state + Subtitles butonu.
