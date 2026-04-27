# LingoFlow AI — Özellikler ve İşleyiş (Deep Dive)

Bu belge iki bölümden oluşur:

1. **Kullanım Kılavuzu** — Hangi özellik ne işe yarar ve son kullanıcı nasıl kullanır?
2. **Perde Arkası (Deep Dive)** — Bir özellik tetiklendiğinde istemci, Next.js API’leri, Supabase ve Gemini arasında neler olur? Hangi kontroller yapılır, hangi tablolar okunur/yazılır, hangi önbellekler devreye girer?

Not: İstemci katmanında neredeyse tüm veri erişimi **React Query** ile yapılır; sunucu yanıtları mümkün olduğunca `queryKeys` ile önbelleğe alınır. Tüm korumalı sayfalar `src/middleware.ts` ile oturum kontrolünden geçer.

---

## 1) Kullanım Kılavuzu

### 1.1 Kayıt, giriş, parola

- **/register** — e-posta + parola ile hesap oluşturulur. E-posta doğrulaması gerekirse `/auth/callback` dönüşünde oturum kurulur.
- **/login** — girişten sonra otomatik olarak `/dashboard` veya `?next=` parametresine yönlendirir.
- **/forgot-password** — e-postaya sıfırlama bağlantısı gönderilir.
- **/update-password** — yeni parola belirlenir.
- Girişli kullanıcı auth sayfalarına girerse `middleware` onu doğrudan dashboard’a yönlendirir.

### 1.2 Workspace (web’de analiz)

- `/workspace` — üstte metin alanı + kaynak dil seçimi (ya da “auto”).
- Metin yapıştırılıp **Çevir** denildiğinde sonuç kartı kartın altına eklenir.
- Kart üzerinde: tür rozeti (word/phrase/sentence/paragraph), kaynak → hedef dil rozetleri, çeviri, breakdown, örnekler, “refresh” ile yeniden analiz.

### 1.3 Chrome uzantısı

- Uzantı yüklendikten sonra herhangi bir web sayfasında metin seçildiğinde seçimin yanına bir “LingoFlow” chip’i belirir. Tıklayınca yan panel açılır ve analiz başlar.
- Kısayol: **Alt+Shift+T** seçimi doğrudan analize gönderir.
- Yan panelde üç ana yüzey vardır: **çeviri / analiz**, **tarihçe**, **kütüphane (son eklenenler)**.
- Panel arayüzü, kullanıcının hedef diline göre Supabase’ten çekilen `extension_ui` sözlüğü ile yerelleşir.

### 1.4 Kütüphane

- `/library` — Liste + kart görünümü.
- Filtreler: **kaynak dil** (kullanıcıda mevcut diller otomatik listelenir), **durum** (tümü / öğreniliyor / ustalaşıldı), **sıralama** (en yeni / en eski).
- Girişe tıklayınca bottom-sheet ile detay analiz.
- Toplu seçim: checkbox’larla birden fazla satır seçilip **ustalaşıldı**, **öğrenmeye geri al** veya **kütüphaneden çıkar** yapılabilir.

### 1.5 Dashboard

- `/dashboard` — üstte karşılama (kullanıcının profil adı veya e-posta prefix’i).
- Metrik kartları: **hacim** (toplam takipteki kelime), **ustalaşılan**, **ortalama mastery**, **streak**, **rank**.
- Son 7 gün aktivite bar chart (kütüphane eklemelerine göre).
- Son 5 aktivite: “eklendi / tekrar edildi / ustalaşıldı”.

### 1.6 Eğitim (Flashcard)

- `/training` — havuz (library / global) ve kart kaynak dili seçilir, oturum başlatılır.
- `/training/flashcard` — her kart ön yüz (kaynak terim) → arka yüz (çeviri + mini analiz).
- **Biliyorum** / **Bilmiyorum** cevapları her kart için anında kaydedilir.
- Oturum bitiminde özet + **+1 rank point**.

### 1.7 Topluluk

- `/community` — öne çıkan kullanıcılar (rank leaderboard), trend kelimeler (view_count), **günün kelimesi**.
- “Kütüphaneye ekle” butonu günün kelimesini takip listesine alır.

### 1.8 Ayarlar

- `/settings` — profil adı, timezone, tercih edilen dil, arayüz dili (TR/EN), otomatik kütüphane ekleme, tercih edilen kaynak dil, uzantı kurulum bağlantıları.

---

## 2) Perde Arkası (Deep Dive)

Aşağıda her özellik için “bir tıklamada ne oluyor” sırasıyla anlatılmıştır. Tüm korumalı yollarda ortak ilk adımlar:

1. İstek → **Next.js middleware** (`src/middleware.ts`).
2. Middleware Supabase SSR cookie client’ı oluşturur, `auth.getUser()` ile oturumu doğrular.
3. Oturumsuz istek protected bir yola giderse `/login?next=...`’e redirect.
4. API route’ları ise oturum yoksa **401** döner.

Supabase erişimi iki şekilde yapılır:
- **SSR Client** (`src/lib/supabase/server.ts`) — cookie ile kullanıcı bağlamı (RLS uygulanır).
- **Admin Client** (`src/lib/supabase/admin.ts`) — service role; yalnızca sunucuda ve RLS dışında güvenli sorgular için (ör. global havuz, view_count artırma).

---

### 2.1 Giriş / kayıt akışı

**Kullanıcı eylemi:** `/login` formunda e-posta + parola → **Giriş**.

1. Tarayıcı `POST /api/auth/login` çağırır → `src/app/api/auth/login/route.ts`.
2. Route handler SSR client oluşturur, `supabase.auth.signInWithPassword` çalıştırır.
3. Hata varsa `mapAuthError` ile Türkçeye çevrilmiş mesaj + 401 döner.
4. Başarılıysa oturum cookie’si yanıta yazılır; ayrıca `ensureTranslateProfileForUser` ile `translate_profiles` satırı **yoksa oluşturulur** (e-postadan türetilmiş ad, varsayılan dil, UTC timezone).
5. İstemci yönlendirme yapar → middleware artık `user` gördüğü için `/dashboard`’a izin verir.

**Kayıt (`/register`):** `supabase.auth.signUp` → e-posta onayı gerekiyorsa `/auth/callback?code=...` dönüşü → `exchangeCodeForSession` → profil ensure → `next` hedefine redirect.

**Şifre akışı:** `/forgot-password` → `supabase.auth.resetPasswordForEmail`; link tıklandığında `/update-password` sayfası `supabase.auth.updateUser({ password })` ile tamamlar.

---

### 2.2 Metin analizi (`/api/translate`) — en kritik akış

**Kullanıcı eylemi:** Workspace’te “Çevir” veya uzantıda chip’e tıklama.

1. **Auth**: `resolveRequestAuth(request)` çalışır. Bu helper hem cookie hem `Authorization` header senaryolarını destekler; oturum yoksa 401.
2. **Gövde doğrulaması**: `text` 1–50.000 karakter, opsiyonel `refresh`, opsiyonel `parentSentence` (drill-down: bir cümlenin parçasını daha derin analiz için), opsiyonel `targetLanguage` override.
3. **Profil okuma**: `fetchTranslateProfileRow` ile kullanıcının `preferred_language`, `source_language`, `auto_add_to_library` değerleri alınır.
4. **Stats ensure**: `fetchTranslateProfileStatsWithEnsure` ile `translate_profile_stats` satırı yoksa oluşturulur (lang mix, view sayaçları için).
5. **Kaynak dil adayları**: `buildSourceLangProbeOrder` kullanıcının tarihsel `source_lang_percentage` / `source_lang_mix` dağılımı + yedek dil zinciri ile **sırayla denenecek dilleri** belirler (Gemini classify ile birleştirilir; franc kullanılmaz).
6. **Fingerprint**: `contentFingerprint(text, targetLang)` — aynı metin + aynı hedef dilin tekrar tekrar AI’a gitmemesi için.

**Önbellek 1 — v2 fingerprint cache** (`!refresh` ise): `findCachedAnalysisByFingerprint` `translate_{paragraph,sentence,phrase,word}_analyses` tablolarında arar. Kullanıcının tercih ettiği kaynak dille uyuşuyorsa ve kind uygunsa yanıt **doğrudan** JSON ile döner. Word ise ayrıca takip kaydı ensure edilir.

**Önbellek 2 — global word cache**: Tek token’lık metin için `translate_word_analyses` tablosunda `term` + kaynak dil + hedef dil bakılır. Hit varsa:
- `autoAddToLibrary` açıksa kullanıcı kelimeyi takibe alır (`ensureUserTracksWordAnalysis`).
- `view_count` artırılır.
- Dictionary payload’a dönüştürülüp cevap verilir.

**Cache miss → Gemini çağrıları**:

1. **Classify** — `buildClassifyPrompt` + schema ile Gemini’ye metnin `content_type`’ı (`word | phrase | sentence | paragraph`), kaynak dil, özel/gizli olup olmadığı sorulur. Geçerli metin değilse 422 “geçerli ifade değil” döner.
2. Kullanıcının `preferred source` ayarı varsa ve metin tek token’dan fazlaysa classify sonucunun üstüne yazılır.
3. `resolveSourceLangForStorage` yalnızca classify çıktısı (+ ASCII tek kelime kuralı) ile **nihai kaynak dili** belirler.
4. `incrementSourceLangUsage` kullanıcının kaynak dil karışımını günceller (bir sonraki metin için sıralamayı iyileştirir).
5. **İçerik tipine göre ikinci çağrı**:
   - `word` → `buildDictionaryWordPrompt` + schema (sözlük analizi).
   - `phrase` → `buildPhrasePrompt` (kollokasyon/gloss parçaları).
   - `sentence` → `buildSentencePrompt` (UD POS breakdown).
   - `paragraph` → `buildParagraphPrompt` (cümle bazlı bölümleme). Yanıtın indeksleri orijinal metinle hizalı değilse `repairParagraphPayload` ile onarılmaya çalışılır; hâlâ uyuşmazsa 502 döner.
6. Yanıt normalize + tip-guard ile doğrulanır (`isDictionaryAnalysisPayload`, `clampUdPartsSentence`, vs.).

**Kalıcılaştırma**:
- `insert{Paragraph,Sentence,Phrase,Dictionary}Entry` ile ilgili `translate_*_analyses` tablosuna yazılır; `fingerprint`, `isPrivate`, `ai_payload` kaydedilir.
- Word için ayrıca `translate_word_analyses` tablosuna `version: 0` satırı upsert edilir (global havuz için). `refresh` true ise yeni versiyonlu premium satır açılabilir.
- `autoAddToLibrary` açıksa `translate_user_tracked_words`’a satır ensure edilir.
- `view_count` artırılır.

**Yanıt**: `{ ok, kind, recordId, sourceLang, targetLang, isPrivate, data, fromCache, wordAnalysisId?, libraryTrackedEntryId? }`. Log kaydında prompt/candidate token sayıları ve hesaplanan **USD maliyet** tutulur.

---

### 2.3 Chrome uzantısı akışı

**Kullanıcı eylemi:** Web sayfasında metin seçip chip’e tıklamak, ya da Alt+Shift+T.

1. **Content script** (`src/extension/content.ts`) chip’i DOM’a enjekte eder; kullanıcı seçim yaptığında çip belirir. Çipe tıklandığında `chrome.runtime.sendMessage({ type: "TRANSLATE", text })` mesajı atılır.
2. **Service worker** (`background.ts`) mesajı alır → `runTranslate` fonksiyonu:
   - `translateUi` durumunu `loading`’e çeker ve `chrome.storage.local.set` ile panel’e yayınlar.
   - `openSidePanelBestEffort` ile yan panel açılır (başarısızlık analiz akışını durdurmaz).
   - `syncSettingsFromServer` → `GET /api/settings` ile auth + `extensionUi` dizeleri + `autoAddToLibrary` bilgisi çekilir. Farklı origin (örn. localhost/127.0.0.1) denenir.
   - `POST /api/translate` çağrılır. 401 gelirse, açık bir uygulama sekmesi varsa **o sekmedeki content script’e fetch delege edilir** (`translateViaContentTab`); böylece Chrome’un service worker’da cookie göndermeme sorunu aşılır.
3. Başarılı envelope `chrome.storage.local.set({ translateUi: { status: "done", envelope, ... } })` ile kaydedilir.
4. **Side panel** (`sidepanel.ts`) `chrome.storage.onChanged` ile bu değişimi dinler; `renderTranslateEnvelopeHtml` ile HTML üretir, `wireTranslateEnvelopeInteractions` ile drill-down tıklamalarını (parça → kelime detayı) bağlar.
5. `fetchTranslateHistory` arka planda `GET /api/translate/history` çağırır → yan panelin “Son” sekmesini doldurur.
6. `settings.extension_ui` Supabase tablosundan gelen kullanıcı dilinde string’ler eksikse kod tarafındaki `DEFAULT_EXTENSION_UI` devreye girer (i18n fallback).

---

### 2.4 Kütüphane (`/library`)

**Liste (`GET /api/library/entries`):**

1. SSR client + auth kontrolü.
2. Query string okunur: `sourceLang`, `status`, `sort`, `limit`, `cursor` (base64 offset).
3. Toplam sayı için head-count sorgusu (`translate_user_tracked_words` + join’li filtre).
4. Asıl listeleme: `translate_user_tracked_words` satırları `translate_word_analyses` ile join → her satırda `term`, `gloss` (meaning_json’dan türetilir), `mastery_score`, `status`, `source_lang` döner.
5. Kullanıcının kütüphanesindeki **kaynak dillerin özet listesi** de ayrı bir sorgu ile döner (filtre dropdown’ı için).
6. `hasMore` ve `nextCursor` üretilir; istemci React Query `useInfiniteQuery` ile devralır.

**Detay (`GET /api/library/entries/[id]`):** tracked satır + join’li analiz, `meaningJsonToLearnerAnalysis` ile UI’ya uygun şekle dönüştürülür.

**Silme (`DELETE /api/library/entries/[id]`):** RLS’le kullanıcının kendi satırı olduğu doğrulanır, `.delete().select()` satırı döner, 404/500 ayrımı yapılır.

**Batch (`PATCH /api/library/entries/batch`):** `{ ids: [], action: "mastered" | "learning" | "untrack" }`.
- `mastered` → `status = mastered`, `mastery_score = 100`.
- `learning` → `status = learning`, `mastery_score = 0` (yeniden çalışmaya alma).
- `untrack` → tek sorgu ile çoklu `DELETE`.
- Maks 200 id, input sanitizasyonu.

**Paylaşımlı kelime analizi (`GET /api/word-analyses/[id]`):** Kütüphane satırı olmadan sadece global `translate_word_analyses` (v0) okunur. Kullanıcının takip durumu tespit edilir (`trackedEntryId`, `trackStatus`). Topluluk akışından gelen “takip et” butonu buradan beslenir.

---

### 2.5 Dashboard (`/api/dashboard`)

1. Auth kontrolü.
2. **Paralel üç sorgu**: kullanıcının `translate_user_tracked_words` satırları + `translate_profiles` + `translate_profile_stats` (ensure’lı).
3. Takip edilen satırlardan **tekil `word_analysis_id`’ler** çıkarılır; tek bir `in(...)` sorgusuyla `term` değerleri toplanır (son aktivite listesi için).
4. **Timezone çözümü**: `x-user-timezone` header → profile.timezone → UTC öncelik sırası.
5. **Metrikler**:
   - `volume` = stats’taki `tracked_words_count` (yoksa row sayısı).
   - `masteredWords` = `status = mastered` olan sayım.
   - `averageMastery` = `mastery_sum / tracked_words_count` (yoksa in-memory ortalama).
   - `streakDays` — her satırın `created_at` ve `last_reviewed_at` değerlerinden **aktif gün seti** çıkarılır; `calculateConsecutiveDayStreakFromCalendarDates` ile bugünden geriye kesintisiz gün sayısı hesaplanır.
   - `rankPoint` — `translate_profile_stats.rank_point`.
6. **Weekly activity**: Son 7 gün için `getCalendarDatesEndingToday(tz, 7)` ile günler oluşturulur; her `tracked` satırının `created_at`’ı kullanıcı zamanına çevrilip günlere yazılır.
7. **Recent**: En yeni 5 satır; status ve `last_reviewed_at` kombinasyonuna göre tip (added / reviewed / mastered) belirlenir.

Sonuç tek JSON ile döner, istemci React Query ile cache’ler.

---

### 2.6 Flashcard eğitimi

**Oturum başlatma (`POST /api/training/flashcard/pool`):**

1. Auth + profil okuma; `target_lang` profilden gelir.
2. `poolSource`: **global** ise Supabase RPC `pick_random_global_flashcard_words(source, target, limit)` çağrılır — bu fonksiyon ağırlıklı rastgele seçim yapar.
3. `poolSource`: **library** ise kullanıcının `translate_user_tracked_words` satırları `status = learning` + `source_lang` filtresiyle çekilir; `libraryCandidateWeight(mastery, lastReviewedAt)` her kart için bir ağırlık üretir (düşük mastery + eski tekrar → yüksek ağırlık).
4. `weightedSampleWithoutReplacement` ile `FLASHCARD_POOL_SIZE` kadar kart seçilir.
5. Her kart `toFlashcardCardPayload` ile UI için minimal payload’a dönüştürülür.
6. Havuzda yeterli kelime yoksa `warning` alanı ile dönülür (“sadece X kelime bulundu”).

**Kart cevabı (`POST /api/training/flashcard/answer`):**

1. Auth + body doğrulaması (`wordAnalysisId`, `answer`, `poolSource`, `cardSourceLang`).
2. Hedef dilin profille eşleştiği ve `translate_word_analyses.version === 0` olduğu doğrulanır (versiyonlu analizlerde sahtecilik önlenir).
3. `translate_user_tracked_words`’da mevcut satır bakılır:
   - **library** modunda satır yoksa hata (takip dışı kart olamaz).
   - **global** modda satır yoksa yeni eklenir (havuzdan çekilen global kelime otomatik takibe girer).
4. `computeMasteryAfterAnswer` (known → puan yükselir, unknown → düşer; eşik geçilirse `mastered`). Yeni değerler yazılır, `last_reviewed_at` güncellenir.
5. Yanıt: önceki ve sonraki mastery ile yeni status.

**Oturum tamamlama (`POST /api/training/flashcard/complete`):**

1. Özetteki her öğe `isSummaryItem` tip kontrolünden geçer.
2. `translate_training_sessions` tablosuna `activity_type = "flashcard"` + `summary_json` olarak tek satır insert edilir.
3. RPC `increment_translate_rank_points(p_delta: 1)` → `translate_profile_stats.rank_point` +1.
4. Hata olursa kullanıcıya spesifik mesaj döner.

---

### 2.7 Topluluk (`GET /api/community`, `POST /api/community`)

**GET akışı:**

1. Auth + admin client hazırlığı.
2. **Featured leaders**: RPC `get_community_featured_leaders(p_limit: 4)` → rank point sıralaması.
3. **Trending**: admin ile `translate_word_analyses` üzerinden `view_count` desc, `version = 0`, ilk 200. Kod tarafında `isPrivate` olanlar atılır ve `inputType === "word"` olan ilk 50 öğe trend listesi olur.
4. **Günün kelimesi**:
   - Profil + stats okunur (lang mix).
   - `pickWeightedSourceLang` → en çok kullanılan dil %72, nadir dil %28 olasılıkla seçilir (monotoni kırmak için).
   - Kullanıcının mevcut takip ettiği kelimeler `excludeIds`’e eklenir.
   - RPC `pick_community_word_candidate(target, source, exclude)` → bir kelime önerir.
   - Başarısızsa diğer dillerle, sonra `pick_community_word_any_source` ile deneme.
   - Hâlâ yoksa `pick_community_word_from_library(user_id)` ile kullanıcının kendi kütüphanesinden bir öğe (`canAdd = false`).
5. Kullanıcı zaten takip ediyorsa `isTracking/trackStatus` alanları da döner.

**POST akışı:** `{ wordAnalysisId }` → analiz v0 olarak bulunur, tip kontrolü (`inputType === "word"`) yapılır, `ensureUserTracksWordAnalysis` ile `translate_user_tracked_words` satırı açılır; döndürülen `trackedEntryId` ile UI günceller.

---

### 2.8 Ayarlar (`/api/settings`)

**GET:**

1. Auth denendi mi? (Anonim de çağrılabilir — uzantı initial load için.)
2. Auth varsa `translate_profiles` okunur; yoksa ensure edilir (ilk kullanım); hatta Supabase tabloları eksikse **degraded** cevap döner (ör. `profileSyncFailed: true`).
3. `translate_profile_stats` ensure edilir → `rank_point` okunur.
4. `extension_ui` servisi (`getExtensionUiStrings(locale)`) kullanıcı diline göre **Supabase’teki string’leri kod defaultları ile merge eder**. Böylece uzantı arayüzü tamamen veritabanından yönetilebilir, eksik anahtarlar kod fallback’iyle doldurulur.
5. Anonim çağrıda sadece `app_settings` tablosundaki varsayılan dil + default UI string’leri dönülür.

**PATCH:** `preferred_language`, `name`, `timezone`, `source_language` (ya da `null`), `auto_add_to_library` güncellemelerini tek bir upsert’te yazar. Her alan için dil/timezone doğrulaması yapılır. Boş name gelirse e-postadan üretilen ad kullanılır.

---

### 2.9 Tarihçe (`/api/translate/history`)

- 4 farklı analiz tablosundan (paragraph / sentence / phrase / word) paralel olarak son 20’şer satır çekilir.
- Her biri `mapRow` ile UI’ye uygun `{ kind, id, term, gloss, sourceLang, targetLang, createdAt }` şekline sokulur.
- İstemciye `FINAL_LIMIT` kadar birleştirilmiş liste döner.
- **Detay endpoint**: `/api/translate/history/[kind]/[id]` → ilgili tablo + `ai_payload` → envelope ile uyumlu JSON; uzantı side panel bu endpoint’ten geçmiş bir analizi yeniden yükler.

---

### 2.10 Orta katman (middleware) ve korumalı yollar

- Her istekte Supabase SSR client cookie’leri okur ve yanıta set eder (token rotation).
- `/dashboard`, `/library`, `/training`, `/community`, `/settings` → oturumsuz kullanıcı login’e gider (`next` query parametresiyle).
- `/login`, `/register`, `/forgot-password`, `/update-password` → oturumlu kullanıcı direkt dashboard’a döner.
- Static ve public asset’ler matcher tarafından hariç tutulur.

---

### 2.11 Çok dillilik (UI + içerik)

- **UI i18n** — `src/lib/i18n/*`. Cookie `ui_locale` → `I18nProvider` dictionary yükler. `ProfileI18nBridge`, profil değiştiğinde cookie’yi günceller.
- **İçerik dili** — kullanıcının `preferred_language` ayarı Gemini prompt’larına girer (`targetLangName` + `targetLangCode`). AI cevabını her zaman bu dile çevirir.
- **Uzantı i18n** — `extension_ui` tablosu + kod varsayılanları. Arayüz string’i her API cevabında flat map olarak uzantıya gider, `chrome.storage.local` önbellekler.

---

### 2.12 Güvenlik ve güvenilirlik

- **RLS** — `translate_user_tracked_words`, `translate_*_analyses`, `translate_profiles` gibi kullanıcıya özel tablolarda her satır `user_id = auth.uid()` ile erişim kısıtlı. API’ler user context client kullandığı için otomatik devreye girer.
- **Admin client** — yalnızca global okumalar (trend, global havuz) veya view_count artırmak gibi idempotent işler için.
- **CORS** — uzantıdan gelen isteklerde `EXTENSION_ALLOWED_ORIGINS` çevre değişkeniyle whitelisting.
- **Request ID + log** — her API `getOrCreateRequestId` ile bir id üretir, `createRequestLogger` ile yapılandırılmış JSON log basar (ör. `translate_ok`, `training_answer_ok`).
- **Degraded cevaplar** — Supabase tabloları eksikse kullanıcıya anlamlı mesaj + minimum özellik seti döner; uygulama komple çökmez.
- **Gemini hata sınıflaması** — JSON parse başarısız → 502 “Could not parse the response.”, model hatası → 502 “Analysis service is unavailable.”, geçersiz seçim → 422 “invalid_selection”.

---

### 2.13 Önbellek katmanları (özet)

1. **İstemci** — React Query `queryKeys` ile `/api/settings`, `/api/dashboard`, `/api/library/entries`, `/api/community` cache’leri.
2. **`translate_*_analyses` fingerprint cache** — aynı metin + hedef dil kombinasyonunu AI’a göndermeden geri döndürür.
3. **`translate_word_analyses` global cache** — tek kelime analizlerini kullanıcılar arası paylaşır, `view_count` sayacı ile popüler kelimeleri ortaya çıkarır.
4. **Uzantı `chrome.storage.local`** — `translateUi`, `extensionUi`, `extensionLibraryRecent`, `extensionAuthenticated` gibi durumları panel yeniden açıldığında hemen render etmek için saklar.

Bu katmanlar sayesinde AI maliyeti kontrol altında tutulurken, aynı kullanıcının ve topluluğun deneyimi **anında (millisaniyeler içinde)** geri yüklenebilir.

---

## 3) Özetle: bir kelimeyi öğrenme akışı, kaput altında

1. Kullanıcı bir haber sitesinde “ephemeral” kelimesini seçer → chip’e tıklar.
2. Content script service worker’a `TRANSLATE` mesajı atar.
3. Service worker `/api/settings`’i çağırarak auth’u doğrular ve uzantı UI string’lerini tazeler.
4. `/api/translate` çağrılır; `resolveRequestAuth` oturumu doğrular, profil + stats okunur.
5. `contentFingerprint` hesaplanır → fingerprint cache miss → `translate_word_analyses` global cache’inde “ephemeral / en / tr” bakılır.
6. Global cache hit yoksa Gemini **classify** prompt’u çalışır → `content_type: "word"`, `source_lang: "en"`.
7. **dictionary** prompt’u şema destekli çağrılır; POS, IPA, anlam, örnekler döner.
8. Yanıt `translate_word_analyses` (v0, public) + `translate_dictionary_entries` (fingerprint cache) tablolarına yazılır.
9. `autoAddToLibrary` açıksa `translate_user_tracked_words`’e kullanıcı için takip satırı eklenir.
10. `view_count` artırılır, lang_mix güncellenir, kullanıcının bir sonraki analizi için kaynak dil sıralaması yeniden hesaplanmış olur.
11. Envelope yanıtı service worker’a döner → `chrome.storage.local` güncellenir → **side panel** yeni duruma render edilir → `fetchTranslateHistory` son analiz listesini tazeler.
12. Kullanıcı aynı kelimeyi yarın tekrar seçerse adım 5 veya 6’da cache hit olur, AI çağrısı yapılmaz.
13. Flashcard oturumunda bu kelime havuza girebilir; “Bilmiyorum” cevabı mastery’yi düşürür, tekrar ağırlığını artırır. Bilerek yapılan cevap `mastery_score = 100` ile `mastered` statüsüne çevirir ve dashboard’da ustalaşılan kelime sayısını artırır.

Bu döngü tam olarak LingoFlow AI’ın vaadini somutlaştırır: **anla → kaydet → tekrarla → keşfet**.

---

*Son güncelleme: Nisan 2026*
