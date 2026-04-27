# LingoFlow AI — Proje Sunumu

Bu belge, **LingoFlow AI** projesinin ne olduğunu, kimler için tasarlandığını ve hangi özelliklerle öne çıktığını özetler. Sunum, demo veya portföy metni olarak kullanılabilir. Özelliklerin perde arkası için ayrıca [SUNUM_FEATURE_FLOWS.md](SUNUM_FEATURE_FLOWS.md) belgesine bakılabilir.

---

## Bir cümleyle

**LingoFlow AI**, web sayfalarında seçtiğiniz metni yapay zeka ile derinlemesine analiz eden; çeviriyi tek başına değil, **bağlam, gramer ve örneklerle birlikte** sunan; kelimelerinizi bulutta bir kütüphanede toplayıp **dashboard, flashcard ve topluluk** özellikleriyle pekiştirmenizi sağlayan modern bir dil öğrenme platformudur.

---

## Çözdüğü problem

Geleneksel sözlükler genelde “karşılık” verir; öğrenen kişi için **neden böyle**, **cümlede nasıl duruyor**, **hangi tonu taşıyor** gibi sorular yanıtsız kalır. Ayrıca öğrenilen kelimeler çoğu zaman tarayıcıda kalır, tekrar ve ilerleme takibi zayıftır.

LingoFlow AI bu boşluğu doldurur: **tek tıkla derin analiz**, **bulutta senkronize kütüphane**, **dashboard ile motivasyon**, **flashcard ile tekrar** ve **topluluk** katmanı bir arada sunulur.

---

## Hedef kitle

- Yabancı dilde okuyan, çalışan veya içerik tüketen kullanıcılar
- Kelime ve ifadeleri **bağlamda** öğrenmek isteyenler
- İlerlemesini görmek ve düzenli tekrar yapmak isteyenler
- Birden fazla dili aynı platformda takip etmek isteyenler

---

## Teknoloji özeti

| Katman | Seçim |
|--------|--------|
| Web uygulaması | Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS 4 |
| Veri & auth | Supabase (Postgres, SSR cookie oturumu, RLS, RPC fonksiyonları) |
| Yapay zeka | Google Gemini — `application/json` response schema ile tipli “dil öğretmeni” çıktısı |
| Kaynak dil sezgisi | Gemini `classify` (+ profil kaynak dili kilidi); kullanıcı `source_lang_mix` sırası yalnızca classify prompt tie-breaker’ında |
| Durum yönetimi | React Query (sorgu/mutation, sayfa yenileme, infinite list) |
| Tarayıcı entegrasyonu | Chrome Extension (MV3 service worker + side panel + content script) |
| Çok dillilik | Arayüz i18n (TR/EN, cookie ile kalıcı); Gemini çıktısının dili profilden seçilebilir |
| Zaman | Luxon + IANA TZ (haftalık grafik, streak hesapları kullanıcı yerel saatiyle tutarlı) |

Bu yapı, hem güvenli oturum yönetimi hem de ölçeklenebilir API tasarımı için uygundur.

---

## Temel özellikler

### 1. Akıllı metin analizi (çeviri + öğretmen modu)

Seçilen metin, düz çeviri yerine **içerik tipi** otomatik sınıflandırılarak işlenir:

- **word** — tek kelime → sözlük benzeri derin analiz (POS, IPA, anlam, örnek cümleler, kollokasyonlar)
- **phrase** — kısa kalıp/ifade → parça parça gloss + kullanım tonu
- **sentence** — tam cümle → kelime/parça dökümü (`breakdown`), gramer etiketleri (UD POS), anlam
- **paragraph** — uzun metin → cümle bazında bölümlendirilmiş çeviri ve analiz (kaynak metinle hizalı indeksler)

Her yanıtta kaynak ve hedef dilin **ISO kodu + insan-okunur adı**, öğrenen dilinde açıklamalar, örnek kullanımlar ve (gerekirse) telaffuz bilgisi bulunur. Amaç: “Ne diyor?” değil, **“Nasıl çalışıyor ve nerede kullanılır?”** sorusuna cevap vermek.

### 2. Chrome uzantısı — okuduğunuz yerde öğrenin

- Herhangi bir sitede metin seçip analiz tetiklenir (seçim üstünde beliren chip veya **Alt+Shift+T** kısayolu).
- Yan panelde (`chrome.sidePanel`) sonuçlar gösterilir; web akışınızı bölmeden çalışır.
- Arayüz metinleri Supabase `extension_ui` tablosundan kullanıcı diline göre beslenir; eksik çeviriler kod tarafındaki varsayılanlara düşer.
- Service worker + content script köprüsü sayesinde **Chrome çerez kısıtlamaları** aşılır; oturum açık olduğu sürece uzantı da oturumlu çalışır.
- Son analizlerin özet listesi ve tek tıkla geri yükleme (history) yan panelde bulunur.

Böylece öğrenme, **gerçek içerikle** (haber, makale, dokümantasyon) bağlantılı kalır.

### 3. Kütüphane — kelimeleriniz tek yerde

- Analiz edilen kelimeler (word tipi) `autoAddToLibrary` açıkken otomatik kütüphaneye düşer; bulutta tutulur.
- Girişlerde **mastery score (0–100)** ve **learning / mastered** durumu ile hangi kelimelerin güçlü/zayıf olduğu görülebilir.
- Filtreler: kaynak dile göre, duruma göre (tümü / öğreniliyor / ustalaşıldı), tarih sıralaması, infinite scroll.
- Toplu işlemler: seçili girişleri **ustalaştı olarak işaretle / öğrenmeye geri al / kütüphaneden çıkar**.
- Detay sayfası: analizi yeniden görüntüleme, tekrar durumu ve son inceleme zamanı.

### 4. Dashboard — motivasyon ve özet

- Üst metrikler: **eklenen kelime hacmi**, **ustalaşılan kelime sayısı**, **ortalama ustalık puanı**, **streak (seri) gün sayısı**, **rank point** (etkinlik puanı).
- **Son 7 günlük** kütüphane eklemeleri sütun grafiği (kullanıcı timezone’u ile hizalı).
- Son aktiviteler listesi (eklendi / tekrar edildi / ustalaşıldı).
- Tüm hesaplar IANA saat dilimi dikkate alınarak `public.user_calendar` yardımcılarıyla yapılır; gece yarısı farkları öğrenme sırasını bozmaz.

Öğrenmeyi **sayısal ve görsel** olarak hissettirir.

### 5. Eğitim — flashcard oturumları

- Kelime havuzu seçimi: **kendi kütüphaneniz** (learning statüsündekilerden ağırlıklı örnekleme) veya **global havuz** (topluluğa açık analizler).
- Oturum başlamadan **kaynak dil** seçilir (hedef dil profildeki tercih).
- Her kart için iki cevap: **Biliyorum / Bilmiyorum**. Her cevap mastery skorunu ayarlar ve takip kaydını günceller.
- Oturum sonunda toplu özet sunucuya yazılır (`translate_training_sessions`), etkinlik için **+1 rank point** verilir.

### 6. Topluluk

- **Öne çıkan kullanıcılar** — en yüksek rank point (RPC `get_community_featured_leaders`).
- **Trend kelimeler** — en çok görüntülenen halka açık word analizleri (view_count bazlı).
- **Günün kelimesi** — kullanıcının kaynak dil karışımına göre **ağırlıklandırılmış** seçim; zaten takipteki kelimeler hariç tutulur. Uygun global bir kelime yoksa kullanıcının kendi kütüphanesinden bir seçenek sunulur.
- Tek tıkla **kütüphaneye ekleme** (kelime analizini takip listesine alır).

Öğrenmeyi yalnız bırakmaz, keşif ve rekabet hissini destekler.

### 7. Ayarlar ve deneyim

- **Hedef öğrenme dili** — Gemini çıktısının açıklama dili.
- **Kaynak dil tercihi** — belirli bir dile kilitlenmek isteyenler için.
- **Otomatik kütüphaneye ekleme** — analiz edilen kelimeleri takibe al/kapat.
- **Profil**: görünen ad, timezone (IANA), e-posta.
- **Arayüz dili** (TR/EN, cookie ile kalıcı).
- Chrome uzantısı indirme / kurulum yönlendirmesi ve durumu.

### 8. Kimlik doğrulama

- Supabase Auth — e-posta + parola kaydı, giriş, **şifremi unuttum** (e-posta linki → `/auth/callback`), **parola güncelleme**.
- SSR orta katmanı (`middleware.ts`) korumalı yolları (`/dashboard`, `/library`, `/training`, `/community`, `/settings`) oturumsuz kullanıcılardan gizler ve `?next=` ile geri yönlendirir.
- Girişli kullanıcılar auth sayfalarına girdiğinde otomatik olarak dashboard’a yönlendirilir.

---

## Kullanıcı akışı (özet)

1. Hesap oluşturma veya giriş (e-posta onayı varsa callback üstünden dönüş).
2. Ayarlardan **hedef dili**, tercih edilen kaynak dili ve saat dilimini belirleme.
3. (İsteğe bağlı) Chrome uzantısını yükleme ve oturum paylaşımı.
4. Web workspace’te veya uzantıda metin seçip analiz alma.
5. İstenen kelimelerin kütüphaneye akması (veya tek tıkla eklenmesi).
6. Dashboard ile ilerlemeyi görme; flashcard ile tekrar; topluluk ile keşif.

---

## Neden bu proje öne çıkar?

- **Ürün bütünlüğü:** Landing sayfasından, korumalı uygulama alanına, API’lere, topluluğa ve tarayıcı uzantısına kadar uçtan uca bir deneyim.
- **Eğitim odaklı AI:** Serbest metin yerine şema uyumlu, tutarlı “öğretmen” çıktısı; üstelik **çok katmanlı önbellek** ile maliyet kontrolü.
- **Gerçek dünya bağlamı:** Uzantı ile öğrenme, okuduğunuz gerçek metinle bağlı kalır.
- **Veri ve tekrar:** Kütüphane, dashboard, flashcard ve topluluk ile öğrenme döngüsü kapanır.
- **Doğru mühendislik:** SSR cookie oturumu, RLS ile güvenli veri, Supabase RPC ile ağır sorgular, React Query ile tutarlı istemci, timezone-aware istatistikler.

---

## Kapanış

**LingoFlow AI**, dil öğrenmeyi “tek seferlik çeviri”den çıkarıp **anlama, kaydetme, tekrar ve topluluk** ile sürdürülebilir bir alışkanlığa dönüştürmeyi hedefler. Bu sunum metni, projenin kapsamını ve değer önerisini tek bakışta anlatmak için hazırlanmıştır. Perde arkası için [SUNUM_FEATURE_FLOWS.md](SUNUM_FEATURE_FLOWS.md).

---

*Son güncelleme: Nisan 2026*
