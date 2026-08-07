# LingoFlow Chrome uzantısı — panel UI, özellikler ve tasarım kuralları

Kaynak: `src/extension/` (Side Panel, içerik script’i, service worker, `render-translate-html`, `translate-envelope`, `src/lib/extension-ui`).

---

## 1. Mimari ve dosyalar

| Bileşen | Rol |
|---------|-----|
| `sidepanel.html` + `sidepanel.ts` + `sidepanel.css` | Chrome Side Panel ana UI; durum makinesi ve HTML üretimi. |
| `render-translate-html.ts` | Yeni API “envelope” (`paragraph` \| `sentence` \| `phrase` \| `word`) için meta satırı, kartlar ve etkileşim kablolaması. |
| `translate-envelope.ts` | `translateUi` storage şeması; envelope / legacy `LearnerAnalysisJson` ayrımı. |
| `content.ts` | Sayfadaki seçim chip’i, oturum köprüsü (`/api/settings`), gerektiğinde `TRANSLATE_FETCH` ile çeviri köprüsü. |
| `background.ts` | Çeviri POST’u, geçmiş çekme, drill-down yığını, yan panel açma, mesaj yönlendirme. |
| `src/lib/extension-ui.ts` | Panel chrome metinleri (sunucudan `extensionUi` ile override). |

---

## 2. Özellikler

- **Seçimden analiz**: Metin seçilince sabit konumlu floating **chip** (Lucide `languages` ikonu, 36×36 px pill). Tıklanınca `TRANSLATE` mesajı gönderilir.
- **Kısayol**: `Alt+Shift+T` — “Analyze selection” (`manifest.json` → `commands`).
- **Yan panel**: Çeviri başlamadan önce yükleme state’i persist edilir; panel açılışı zaman aşımına karşı korunur (`openSidePanelBestEffort`).
- **Çok adımlı çeviri API**: Sunucu `kind: paragraph | sentence | phrase | word` envelope döner; mod başına farklı kart düzeni.
- **Derin analiz (drill-down)**:
  - Önceki sonuç `translate` ve yeni seçim önceki `selectionText` **içinde** → `drillDown: true`; önceki `done` state navigasyon yığına eklenir.
  - Paragraf: cümle segmentine tıklama.
  - Cümle/deyim/kelime: UD segmentleri, deyim satırları, çekim/örnek/eş-zıt satırları → yeniden analiz (`parentSentence` bağlamı).
- **Geri navigasyon**: Meta satırında sol ok; `TRANSLATE_NAV_BACK` ile yığından önceki analize dönüş. İleri katman için ana içerik **`main-slide-root`** ile sağdan giriş; geri **soldan** giriş — geçmiş panel kaydırması ile aynı **0.32s** ve **cubic-bezier(0.4, 0, 0.2, 1)**.
- **Geçmiş sütunu**: Split panelde sağ plane “Translate History”; kart tıklanınca `FETCH_HISTORY_ITEM` → `translateUi` güncellenir, sonra çeviri plane’ine dönülür.
- **Önbellek**: `fromCache` iken yenile düğmesi **ikon** (`refresh-cw`), metin yerine `title` / `aria-label`.
- **Kelime yer imi**: `wordAnalysisId` varsa bookmark; takipte dolu ikon (`POST /api/community`, `DELETE /api/library/entries/:id`).
- **Oturum**: `logged_out` + “Refresh session”; içerik script’i uygulama sekmesinden `/api/settings` ile `extensionAuthenticated` senkronlar.
- **TTS (seslendirme)**: Sidepanel çeviri sonuçlarında orijinal metin (source hero / paragraf) ve birincil çeviri kartının yanında speaker ikonu. `POST /api/tts` → Gemini TTS (`gemini-2.5-flash-preview-tts`); aynı anda tek playback; toggle play/stop. Gemini başarısız olursa tarayıcı `speechSynthesis` fallback. Breakdown / page-translate hover tip kapsam dışı.

**Legacy yol**: `sidepanel.ts` içindeki `renderDone()` eski `LearnerAnalysisJson` (`inputType`: word/sentence/multiple) için kullanılır. Kütüphane kelime satırı bazen envelope’a map edilir (`libraryLearnerToSuccessEnvelope`).

---

## 3. Panel UI durumları (`paint`)

| Durum | Görünüm |
|-------|---------|
| `idle` | Tek kart: ipucu + **Analyze** vurgusu + `<kbd>Alt+Shift+T</kbd>`. |
| `logged_out` | Merkezi uyarı + “Refresh session” pill butonu. |
| `loading` | Split: sol **hero** (seçim metni, ~80 karakter), soluk **nefes animasyonu**; sağ geçmiş; üstte dil rozeti (`extensionLastMetaBadgeLabel`); `sr-only` “Analyzing…”. Geçmiş plane güncellenirken hero korunabilir (titreme önlemi). |
| `done` | Ana içerik + sağ geçmiş; envelope ise `renderTranslateEnvelopeHtml`, değilse `renderDone`. |
| `error` | Kırmızı mesaj (`--err`). |

---

## 4. Tasarım sistemi (`sidepanel.css`)

### 4.1 Renk ve tema

- `color-scheme: light dark`; `:root` ile light palet ve `@media (prefers-color-scheme: dark)` ile dark palet.
- Semantik token’lar: `--bg`, `--fg`, `--fg-heading`, `--muted`, `--border`, `--accent`, `--accent-soft`, `--surface`, `--surface-strong`, `--surface-elevated`, `--err`, `--shadow`.
- `color-mix()` ile accent türevleri (yumuşak arka plan, kenarlık).

### 4.2 Tipografi ve düzen

- Gövde: `ui-sans-serif` sistem yığını.
- **Hero seçim**: Kelime modu çok büyük `clamp` font; cümle/çoklu daha küçük; IPA `source-hero__pron` ile serif yığını.
- Panel padding **12px**; dikey ritim çoğu yerde **10px** gap (`content-shell`, `mode-grid`, `panel-plane--main`).

### 4.3 Bileşen stilleri

- `.card`: 16px köşe, blur + gölge (idle/error state kartları).
- `.surface-card`: 14px köşe, border.
- **Birincil çeviri**: `.surface-card--translation` — sol **3px accent şerit**, büyük accent renkli değer, sağda **✦** (`.translation-sparkles`).
- `.content-block`: başlıkta sol accent çubuğu (`.section-title::before`); gövde sol ince border (`.section-body`).
- `.badge.badge--lang`: pill, küçük punto, ✦.
- Pill butonlar: `.refresh-analyze-btn`, `.refresh-auth-btn` — `border-radius: 999px`, `focus-visible` outline.
- `.nav-back-btn`: yığında genişleyen animasyon; `.result-meta-row--nav` ile görünür.

### 4.4 Paragraf modu — cümle renkleri

- `.para-sentence-seg--0` … `--5`: altı farklı ana renk döngüsü; hover’da çizgi ve arka plan güçlenir.
- `.para-sentence-seg--repeat`: 7+ cümlede indeks tekrarında **kesik alt çizgi** + güçlü ton.

### 4.5 Breakdown (UD)

- `.bd-seg--0` … `--5`: mod 6 ile dönen alt çizgi + hafif arka plan.
- `.bd-custom-tip`: fixed tooltip (label / çeviri / gloss).
- `.bd-seg--pickable` / `.bd-seg--emphasis`: tıklanabilir ve vurgu varyantları.

### 4.6 Hareket ve erişilebilirlik

- `.panel-planes`: kütüphane plane’i için `translateX(-50%)`, **0.32s** easing.
- `lf-main-slide-enter-forward` / `back`: derin analiz katman girişi **0.32s** (aynı easing).
- `@media (prefers-reduced-motion: reduce)`: slide ve loading nefesi kapatılır.

### 4.7 İçerik chip (`content.ts`)

- Sayfa üzerinde **her zaman koyu panel paleti** (OS temasından bağımsız).
- Animasyon: `translateExtChipIn` 0.18s ease-out.

---

## 5. Mod bazlı içerik (envelope)

| Mod | Özet |
|-----|------|
| **paragraph** | Kaynak tek akışta tıklanabilir cümle span’leri + bir primary translation kartı. |
| **sentence** | Hero + çeviri + uyarı kutusu + breakdown (subhint) + isteğe bağlı Phrases & collocations. |
| **phrase** | Hero + idiomatic kart (literal `.translation-card__literal-gloss`) + tense/prep kartları + breakdown. |
| **word** | Büyük hero + telaffuz/UD satırı + quick gloss + uyarı + lemma (koşullu) + Forms tablosu (`lf-inflection__gram`) + eş/zıt + örnekler (kaynak tıklanabilir). |

Meta satırı: geçmiş (clock), önbellekte yenile, kelimede bookmark; gizli `.translate-selection-anchor` drill bağlamı için `data-selection` / `data-parent`.

---

## 6. Metinler ve yerelleştirme

- `EXTENSION_UI_KEYS` + `DEFAULT_EXTENSION_UI` (`src/lib/extension-ui.ts`).
- `/api/settings` → `extensionUi`, `extensionUiLang`.
- `document.title` = `ui.pageTitle`.

---

## 7. Tasarım ilkeleri (özet)

1. Birincil sonuç: accent şeritli çeviri kartı + sparkle; hiyerarşi hero → kart → içerik blokları.
2. Bölüm başlıkları: küçük uppercase gri (kart) veya çubuklu başlık (content-block).
3. Etkileşilebilir metin: alt çizgi / hover; keyboard Enter/Space ile `role="button"` kalıpları.
4. Animasyon süresi: panel ve derin analiz **0.32s**, aynı easing.
5. Erişilebilirlik: `aria-label`, `aria-busy`, `aria-pressed`, `sr-only` yükleme durumu.

---

## 8. İlgili dosya yolları

- `src/extension/manifest.json` — izinler, side panel path, komutlar.
- `src/extension/config.ts` — varsayılan app origin.
- `src/extension/ext-logger.ts` — konsol log biçimi.
