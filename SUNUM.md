# LingoFlow AI — Proje Sunumu

Bu belge, **LingoFlow AI** projesinin ne olduğunu, kimler için tasarlandığını ve hangi özelliklerle öne çıktığını özetler. Sunum, demo veya portföy metni olarak kullanılabilir.

---

## Bir cümleyle

**LingoFlow AI**, web sayfalarında seçtiğiniz metni yapay zeka ile derinlemesine analiz eden; çeviriyi tek başına değil, bağlam, gramer ve örneklerle birlikte sunan; kelimelerinizi kütüphanede toplayıp çalışma ve topluluk özellikleriyle pekiştirmenizi sağlayan modern bir dil öğrenme platformudur.

---

## Çözdüğü problem

Geleneksel sözlükler genelde “karşılık” verir; öğrenen kişi için **neden böyle**, **cümlede nasıl duruyor**, **hangi tonu taşıyor** gibi sorular yanıtsız kalır. Ayrıca öğrenilen kelimeler çoğu zaman tarayıcıda kalır, tekrar ve ilerleme takibi zayıftır.

LingoFlow AI bu boşluğu doldurur: **tek tıkla derin analiz**, **bulutta senkronize kütüphane**, **dashboard ile motivasyon** ve **topluluk** katmanı bir arada sunulur.

---

## Hedef kitle

- Yabancı dilde okuyan, çalışan veya içerik tüketen kullanıcılar  
- Kelime ve ifadeleri **bağlamda** öğrenmek isteyenler  
- İlerlemesini görmek ve düzenli tekrar yapmak isteyenler  

---

## Teknoloji özeti

| Katman | Seçim |
|--------|--------|
| Web uygulaması | Next.js, React, TypeScript, Tailwind CSS |
| Kimlik ve veri | Supabase (kimlik doğrulama, profil, kelime analizleri, topluluk verileri) |
| Yapay zeka | Google Gemini — “dil öğretmeni” tarzı yapılandırılmış JSON çıktısı |
| Tarayıcı entegrasyonu | Chrome uzantısı (yan panel, kısayol) |
| Çok dillilik | Arayüz i18n (ör. Türkçe / İngilizce); öğrenen dili profilden seçilebilir |

Bu yapı, hem güvenli oturum yönetimi hem de ölçeklenebilir API tasarımı için uygundur.

---

## Temel özellikler

### 1. Akıllı metin analizi (çeviri + öğretmen modu)

Seçilen metin, yalnızca düz çeviri değil; **kelime**, **cümle** veya **daha uzun parça** tipine göre işlenir:

- Kaynak ve hedef dil bilgisi (insan okunabilir dil adlarıyla)  
- Anlam, gramer ve gerekirse cümle içi **parça parça döküm** (`breakdown`)  
- Öğrenen dilinde açıklamalar ve **örnek kullanımlar**  

Amaç: “Ne diyor?” değil, **“Nasıl çalışıyor ve nerede kullanılır?”** sorusuna cevap vermek.

### 2. Chrome uzantısı — okuduğunuz yerde öğrenin

- Herhangi bir sitede metin seçip analiz tetiklenebilir.  
- Yan panelde sonuçlar gösterilir; web akışınızı bölmeden çalışır.  
- İsteğe bağlı kısayol ile hızlı erişim (ör. **Alt+Shift+T**).  
- Uzantı arayüz metinleri, veritabanından çok dilli olarak beslenebilir; eksik çeviriler kod tarafındaki varsayılanlara düşer.  

Böylece öğrenme, **gerçek içerikle** (haber, makale, dokümantasyon) bağlantılı kalır.

### 3. Kütüphane — kelimeleriniz tek yerde

- Analiz ettiğiniz kelimeler kütüphaneye düşebilir; bulutta tutulur.  
- Girişlerde **ustalık (mastery)** gibi ilerleme göstergeleri ile hangi kelimelerin güçlü/zayıf olduğu görülebilir.  
- Detaylı giriş sayfası ile analize geri dönüş ve düzenli takip mümkündür.  

### 4. Dashboard — motivasyon ve özet

- Haftalık aktivite, seri (streak), öğrenilen hacim, sıralama puanı gibi **metrikler**  
- Son aktiviteler (eklendi, tekrar edildi, ustalaşıldı)  
- Kullanıcı saat dilimine uygun takvim günü ile tutarlı istatistikler  

Öğrenmeyi **sayısal ve görsel** olarak hissettirir.

### 5. Eğitim — flashcard oturumları

- Kelime havuzu: **kendi kütüphaneniz** veya **global havuz**  
- Oturum başlamadan kaynak dil seçimi  
- Odak: tekrar ve pekiştirme  

### 6. Topluluk

- Günün kelimesi, trend kelimeler, öne çıkan kullanıcılar gibi **sosyal ve keşif** öğeleri  
- Trend içeriklerden kelimeyi kütüphaneye ekleme gibi etkileşimler  

Öğrenmeyi yalnız bırakmaz, keşif ve rekabet hissini destekler.

### 7. Ayarlar ve deneyim

- Hedef öğrenme dili (AI çıktısının açıklama dili)  
- Profil bilgileri  
- Arayüz dili tercihi  
- Chrome uzantısı indirme / kurulum yönlendirmesi  

---

## Kullanıcı akışı (özet)

1. Hesap oluşturma veya giriş  
2. Hedef dili ve tercihleri ayarlama  
3. (İsteğe bağlı) Chrome uzantısını kurma  
4. Web’de veya uzantıda metin seçip analiz alma  
5. İstenen kelimeleri kütüphaneye alma  
6. Dashboard ve eğitim ile tekrar; topluluk ile keşif  

---

## Neden bu proje öne çıkar?

- **Ürün bütünlüğü:** Landing sayfasından, korumalı uygulama alanına, API’lere ve uzantıya kadar uçtan uca bir deneyim.  
- **Eğitim odaklı AI:** Serbest metin yerine şema uyumlu, tutarlı “öğretmen” çıktısı.  
- **Gerçek dünya bağlamı:** Uzantı ile öğrenme, okuduğunuz gerçek metinle bağlı kalır.  
- **Veri ve tekrar:** Kütüphane, dashboard ve flashcard ile öğrenme döngüsü kapanır.  

---

## Kapanış

**LingoFlow AI**, dil öğrenmeyi “tek seferlik çeviri”den çıkarıp **anlama, kaydetme, tekrar ve topluluk** ile sürdürülebilir bir alışkanlığe dönüştürmeyi hedefler. Bu sunum metni, projenin kapsamını ve değer önerisini tek bakışta anlatmak için hazırlanmıştır.

---

*Son güncelleme: Nisan 2026*
