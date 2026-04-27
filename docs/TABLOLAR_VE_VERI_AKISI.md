# Tablolar ve veri akışı (geliştirici rehberi)

Bu belge, Supabase’deki çeviri / öğrenme ile ilgili tabloların **güncel rolünü**, **hangi kodun hangi alanı neden doldurduğunu** ve **nerede okunduklarını** özetler. Yeni gelen bir geliştirici için tek giriş noktası olarak düşünülmüştür.

---

## Mimari özeti

- **Kimlik**: `auth.users` üzerinden Supabase Auth; uygulama profili `translate_profiles` ile bire bir eşlenir.
- **Çeviri çıktısı**: Büyük ölçüde Gemini’den gelen yapılandırılmış JSON; kullanıcıya özel geçmiş için çeşitli `translate_*_analyses` ve `translate_dictionary_entries` tablolarına yazılır.
- **Paylaşılan kelime önbelleği**: Tek kelime analizleri hem kullanıcıya özel satırda hem de herkesin kullanabileceği `translate_word_analyses` içinde tutulur (`version`: 0 = genel önbellek).
- **Kütüphane**: Kullanıcının takip ettiği kelimeler `translate_user_tracked_words`; bu tablo `translate_word_analyses` v0 satırına FK ile bağlıdır.
- **Özet istatistikler**: `translate_profile_stats` (rank, takip sayısı, mastery toplamı, dil karışımları); çoğu güncelleme tetikleyici (trigger) veya RPC ile yapılır.

---

## Tablo → kod haritası (kısa)

| Tablo | Ana yazım yeri | Ana okuma yeri |
| --- | --- | --- |
| `app_settings` (**deprecated**) | `setTargetLanguage`, SQL (`global_target_lang_mix`) | `getTargetLanguage` yalnızca **yedek**; kanonik dil → `translate_profiles.preferred_language` |
| `translate_profiles` | Auth trigger + `upsertTranslateProfileRow` / kayıt akışı | `/api/translate`, ayarlar, flashcard |
| `translate_profile_stats` | Trigger’lar (`translate_user_tracked_words`), RPC (`increment_translate_rank_points`, `increment_translate_source_lang_usage`) | `settings-service`, `/api/translate` (sıralama / probe sırası) |
| `translate_paragraph_analyses` | `insertParagraphAnalysis` ← `POST /api/translate` | `findCachedAnalysisByFingerprint`, geçmiş API |
| `translate_sentence_analyses` | `insertSentenceAnalysis` ← `POST /api/translate` | Aynı |
| `translate_phrase_analyses` | `insertPhraseAnalysis` ← `POST /api/translate` | Aynı |
| `translate_dictionary_entries` | `insertDictionaryEntry` ← kelime dalı (`POST /api/translate`) | Önbellek araması, geçmiş |
| `translate_word_analyses` | `insertWordAnalysisRow` ← kelime dalı; görüntüleme: RPC | Önbellek, kütüphane, flashcard, topluluk |
| `translate_user_tracked_words` | `ensureUserTracksWordAnalysis`, flashcard `answer`, kütüphane API’leri | Dashboard, eğitim, topluluk |
| `translate_training_sessions` | `POST .../training/flashcard/complete` | Kullanıcının kendi oturum geçmişi |
| `extension_ui` | SQL seed + operasyonel güncelleme | `getExtensionUiStrings` (extension paneli) |

---

## Tablolar (detay)

### `app_settings` (tek satır, `id = 1`) — **deprecated**

**Durum**: Bu tabloyu yeni özellikler için **kaynak gerçek (source of truth)** saymayın. Oturumlu akışta hedef dil **`translate_profiles.preferred_language`** üzerinden tanımlanmalıdır. `app_settings.target_language` yalnızca **geriye dönük uyumluluk**: profil satırında hedef dil çözümlenemezse `getTargetLanguage()` ile son çare okuma.

**Amaç (kalan kullanım)**: Migration 014 ile **global hedef dil dağılımı** (`global_target_lang_mix`) hâlen bu satırda tutuluyor; trigger tarafı kaldırılmadan tablo tamamen düşürülmemelidir.

| Alan | Nasıl doluyor | Neden |
| --- | --- | --- |
| `target_language` | `setTargetLanguage` (service role), bazı admin/legacy yollar | **Deprecated**: `getTargetLanguage` yedekleri; yeni kod profili tercih etmeli |
| `global_target_lang_mix` | `refresh_global_target_lang_mix()` — tüm kullanıcıların takip tablosundan | Analitik / topluluk tarafı; `app_settings` ile ilişkili tek “aktif” aggregate alan olabilir |

---

### `translate_profiles`

**Amaç**: Kullanıcı başına tercihler ve profil bilgisi (`auth.users.id` ile PK).

| Alan | Nasıl doluyor | Neden |
| --- | --- | --- |
| `email`, `name` | Kayıtta trigger `translate_handle_new_user`; güncelleme akışları | Gösterim, e-posta senkronu |
| `preferred_language` | Kullanıcı / istemci | Varsayılan **hedef** çeviri dili; istek gövdesinde `targetLanguage` yoksa kullanılır |
| `timezone` | Profil upsert | Streak / günlük istatistik (IANA) |
| `source_language` | Profil ayarı | `null` = otomatik algılama; dolu ise (ve metin Latin kilidine uygunsa) sınıflandırıcı kaynak dili yerine **kilit** uygulanabilir |
| `auto_add_to_library` | Migration varsayılan `true` | Kelime çevirisinde `translate_user_tracked_words` otomatik oluşturulsun mu |

**Kullanım**: `POST /api/translate` hedef dili ve `autoAddToLibrary` / kaynak kilidi için bu satırı okur (`fetchTranslateProfileRow`).

---

### `translate_profile_stats`

**Amaç**: Kullanıcı özet istatistikleri — **rank puanı** burada tutulur (eski `translate_profiles.rank_point` kaldırılmıştır, migration 010).

| Alan | Nasıl doluyor | Neden |
| --- | --- | --- |
| `tracked_words_count`, `mastery_sum` | `translate_user_tracked_words` üzerindeki trigger (`translate_profile_stats_sync_from_tracked_words`) | Kütüphane boyutu ve ustalık toplamı |
| `rank_point` | RPC `increment_translate_rank_points` (flashcard tamamlanınca) | Liderlik / gamification |
| `source_lang_percentage` | RPC `increment_translate_source_lang_usage` (her başarılı çeviride, service role) | Kaynak dil kullanım sıklığı → **Gemini birleşik prompt’ta kaynak dil sıralaması** için kullanılır |
| `source_lang_mix`, `target_lang_mix` | `refresh_translate_profile_lang_mixes` — takip tablosundan üst 3 dil | Kişiselleştirilmiş dil karışımı gösterimi / sıralama yardımı |

**Okuma**: `/api/translate` içinde `fetchTranslateProfileStatsWithEnsure` ile `probeOrder` ve `rankingForClassifyPrompt` beslenir.

---

### `translate_paragraph_analyses`, `translate_sentence_analyses`, `translate_phrase_analyses`

**Ortak şema**: `user_id`, `source_lang`, `target_lang`, `original_text`, `content_fingerprint` (SHA-256: normalize metin + hedef dil), `is_private`, `ai_payload` (JSON).

**Yazım**: Yalnızca **yeni** çeviri üretildiğinde ve ilgili içerik tipi seçildiğinde `translate-analysis-store` içindeki `insert*` fonksiyonları (`POST /api/translate` switch dalı).

**Fingerprint önbelleği**: `findCachedAnalysisByFingerprint` dört tabloyu paralel tarar; **en yeni** `created_at` kazanır. Böylece aynı metin + hedef dil tekrarlandığında Gemini çağrılmadan dönülür (`fromCache: true`).

**`ai_payload`**: Sınıflandırma sonrası `extractAnalysisNested` ile çıkarılan tip-özel nesne (paragraf / cümle / öbek şeması).

---

### `translate_dictionary_entries`

**Amaç**: Kelime seçimleri için kullanıcıya özel geçmiş satırı (parmak izi ile).

**Yazım**: Kelime dalında `insertDictionaryEntry` — `ai_payload` sözlük şeması (`DictionaryAnalysisPayload`).

**Önbellek**: `findCachedAnalysisByFingerprint` “word” türünde bu tabloyu da kontrol eder; global `translate_word_analyses` ile birlikte en güncel kayıt seçilir.

---

### `translate_word_analyses`

**Amaç**: Paylaşımlı **kelime analizi önbelleği**; flashcard global havuzu, topluluk kelimeleri ve kütüphane FK’si buraya dayanır.

| Alan | Nasıl doluyor | Neden |
| --- | --- | --- |
| `term` | `normalizeTerm(text)` — NFKC, trim, küçük harf | Tekil anahtar parçası |
| `source_lang`, `target_lang` | `resolveSourceLangForStorage` + normalize | Depolama tutarlılığı; tek dil dedektörü kullanılmaz |
| `meaning_json` | `dictionaryPayloadToLearnerAnalysis` ile `LearnerAnalysisJson` | Önbellek ve UI için ortak şema (`inputType: "word"` kontrolü) |
| `version` | `0` = genel önbellek; `refresh: true` ve mevcut v0 varsa `max+1` (**premium yenileme**) | Aynı term çiftinde birden fazla sürüm; uygulama çoğu yerde **v0** bekler |
| `is_premium_analysis` | Yeni sürüm satırında `true`, ilk v0’da `false` | İş kuralı etiketi |
| `view_count` | RPC `increment_translate_word_analyses_view_count` — aynı term triple için tüm satırlarda +1 | Popülarite / metrik |

**Okuma**: `word-analysis-store` (`getWordAnalysisV0Row`, `getWordAnalysisV0RowIfUniqueForTermAndTarget`, vb.); `POST /api/translate` önce parmak izi sonra **global kelime önbelleği** (tek token) yollarını dener.

**Önemli**: Kelime akışında hem `translate_dictionary_entries` hem `translate_word_analyses` yazılır; kütüphane takibi yalnızca **v0 `word_analysis_id`** üzerinden yapılır.

---

### `translate_user_tracked_words`

**Amaç**: Kullanıcının kütüphanedeki kelime satırı (`word_analysis_id` → `translate_word_analyses.id`, **silinince cascade**).

| Alan | Nasıl doluyor | Neden |
| --- | --- | --- |
| `word_analysis_id` | v0 satırının `id`’si (`ensureUserTracksWordAnalysis`) | Tek gerçek öğrenme nesnesi v0 önbellek satırı |
| `source_lang` | Takip oluşturulurken kelimenin kaynak dili | İstatistik ve doğrulama |
| `mastery_score`, `status`, `last_reviewed_at` | Flashcard cevap route’u günceller; yeni satırda varsayılanlar | Aralıklı tekrar / ustalaşma |

Trigger: `translate_profile_stats` satırını ve dil karışımlarını günceller.

---

### `translate_training_sessions`

**Amaç**: Flashcard oturumu kaydı (`activity_type` şimdilik `flashcard`).

**Yazım**: `POST /api/training/flashcard/complete` ile `summary_json`.

**Okuma**: RLS ile yalnızca kendi satırları.

---

### `extension_ui`

**Amaç**: Extension yan paneli için locale başına çevrilebilir etiketler (`strings` JSON).

**Okuma**: `getExtensionUiStrings` — DB yoksa veya satır yoksa kod içi İngilizce varsayılanlarla birleştirilir.

---

## `/api/translate` akışı (özet)

1. **Hedef dil**: İstek gövdesindeki `targetLanguage` → yoksa `translate_profiles.preferred_language` → yalnızca ikisi de boşsa **yedek** `getTargetLanguage()` / `app_settings` (**deprecated**).
2. **Parmak izi önbelleği** (`refresh` değilse): `content_fingerprint(text, targetLang)` — dört analiz tablosundan en güncel eşleşme; tercih edilen kaynak dil ile çakışma varsa önbellek atlanabilir.
3. **Global kelime önbelleği** (tek kelime, `refresh` değilse): `translate_word_analyses` v0, probe sırası (`source_lang_percentage` + fallback zinciri) ve isteğe bağlı “tek satır varsa” yedek arama.
4. **Gemini**: Birleşik prompt + şema (`buildUnifiedTranslatePrompt`, `buildUnifiedTranslateResponseSchema`); sınıflandırma ve analiz tek yanıtta.
5. **Kaydetme**: İçerik tipine göre ilgili `insert*`; kelimede ek olarak `translate_word_analyses` ve isteğe bağlı takip + `view_count`.
6. **İstatistik**: `incrementSourceLangUsage` → `translate_profile_stats.source_lang_percentage` güncellemesi (RPC).

---

## Dosya referansları (arıyorsanız bakın)

| Konu | Dosya / modül |
| --- | --- |
| Çeviri API ve önbellek sırası | `src/app/api/translate/route.ts` |
| Parmak izi ve analiz insert’leri | `src/lib/translate-analysis-store.ts` |
| Kelime önbelleği ve `view_count` | `src/lib/word-analysis-store.ts` |
| Kütüphane takip insert | `src/lib/user-tracked-words.ts` |
| Profil ve dil yedekleri (`app_settings` deprecated) | `src/lib/settings-service.ts` |
| Extension metinleri | `src/lib/extension-ui-service.ts` |
| Şema kaynağı | `supabase/migrations/*.sql` |

---

## Sürüm ve tutarlılık notları

- **`app_settings`**: deprecated; hedef dil için **`translate_profiles.preferred_language`** önceliklidir.
- **Kaynak dil**: Üretimde yalnızca birleşik Gemini yanıtındaki `source_lang` (+ profil kilidi kuralları) kullanılır; ayrı bir franc / n-gram dedektörü yoktur.
- **Kelime sürümleri**: Çoğu okuyucu yalnızca **version 0** ile çalışır (flashcard cevap route’u açıkça v0 kontrol eder).
- **RLS**: Paylaşımlı kelime analizi tablosu `authenticated` için `select`; yazmalar **service role** ile API’den yapılır. Kullanıcıya özel analiz tablolarında okuma/yazma politikaları migration’larda ayrıntılı tanımlıdır.

Bu belge kodla birlikte yaşar: yeni tablo veya RPC eklendiğinde burayı güncellemek iyi bir alışkanlıktır.
