# LingoFlow AI — landing tasarım jetonları

Bu dosya **insan okuması** içindir. Renk değerleri, tipografi eşlemesi ve animasyon adlarının **tek doğru kaynağı** [`src/app/globals.css`](../src/app/globals.css) içindeki `:root` (`--lf-*`) ve `@theme inline` bloklarıdır. Burada drift olmaması için yeni ton eklerken önce CSS’i güncelleyin; bu dokümanı yalnızca açıklama amaçlı tutun.

## Tema ve mod

- Uygulama kökünde `html` sınıfı: `dark scroll-smooth` ([`src/app/layout.tsx`](../src/app/layout.tsx)).
- Gövde arka planı ve metin rengi: `surface` / `on-background` (Material benzeri isimlendirme).

## Tipografi

| Rol     | Font              | Tailwind        | Not                                           |
| ------- | ----------------- | --------------- | --------------------------------------------- |
| Başlık  | Inter             | `font-headline` | Logo, H1–H3, nav, istatistik sayıları         |
| Gövde   | Plus Jakarta Sans | `font-body`     | Paragraflar, formlar                          |
| Etiket  | Inter             | `font-label`    | Üst rozet, küçük uppercase                    |
| İkonlar | Lucide React      | `lucide-react` paketi       | SVG; `currentColor` ile tema renkleri (`text-*`) |

## Renk paleti (anlamlar)

- **surface** ailesi: katmanlı arka planlar (`surface`, `surface-container`, `surface-container-low`, `surface-container-high`, `surface-container-highest`, `surface-container-lowest`).
- **primary / secondary / tertiary**: vurgu, CTA, başarı ve aksan (`secondary` mor, `tertiary` yeşil).
- **on-\***: ilgili yüzey üzerinde okunabilir metin rengi (`on-background`, `on-surface`, `on-primary`, …).
- **outline-variant**: ince çerçeve ve ayırıcılar (çoğunlukla düşük opaklıkla: `/10`, `/20`).
- **error** ailesi: hata / uyarı durumları.
- **surface-bento**: bento ızgarasında ekstra koyu kart (`#1a1c24`).
- **secondary-gradient-end**: kahraman CTA gradientinin ikinci rengi (`#b388ff`).

Tam hex listesi için `globals.css` içindeki `--lf-*` değişkenlerine bakın.

## Köşe yarıçapları

`@theme` içinde `--radius-lg`, `--radius-xl`, `--radius-2xl`, `--radius-3xl`, `--radius-4xl`, `--radius-full` ile hizalanmış pratik ölçekler tanımlıdır (kaynak: `--lf-radius*`).

## Özel yardımcı sınıflar

| Sınıf                 | Amaç                                                |
| --------------------- | --------------------------------------------------- |
| `.glass-panel`        | Yarı saydam panel + blur (uzantı mockup)            |
| `.hero-gradient`      | Kahraman üstü mor radial parlama                    |
| `.reveal` / `.active` | Kaydırınca görünür blok (IntersectionObserver)      |
| `.bento-glow`         | Mor hover gölgesi                                   |
| `.bento-glow-green`   | Yeşil hover gölgesi                                 |
| `.nav-scrolled`       | Navbar scroll sonrası arka plan + alt border         |
| `.text-glow-purple`   | İsteğe bağlı mor metin parlaması (şu an sınırlı kullanım) |

## Animasyonlar

- `animate-pulse-slow`: yavaş nabız (CTA vurgusu).
- `animate-float`: dikey yüzen hareket (telefon mockup).
- `animate-pulse-subtle`: hafif opaklık nabzı (cam panel).

Keyframe adları: `lf-float`, `lf-pulse-subtle` (`globals.css`).

## Ortam değişkenleri

- `NEXT_PUBLIC_EXTENSION_INSTALL_URL`: Landing’deki “Chrome’a Ücretsiz Ekle” bağlantısı; boşsa `#` (bkz. [`.env.example`](../.env.example)).
