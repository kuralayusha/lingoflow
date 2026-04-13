# Supabase Auth (e-posta / parola)

## Ortam değişkenleri

- `NEXT_PUBLIC_SUPABASE_URL` — proje URL’si
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — **anon** public key (Dashboard → Settings → API)
- `NEXT_PUBLIC_APP_URL` — üretim veya geliştirme kök URL’si (yönlendirme ve e-posta linkleri için, sondaki `/` olmadan)

`SUPABASE_SERVICE_ROLE_KEY` yalnızca sunucu tarafı yönetim işleri içindir; tarayıcıda kullanılmaz.

## Supabase Dashboard ayarları

1. **Authentication → URL configuration**
   - **Site URL:** örn. `http://localhost:3000` veya üretim domain’i
   - **Redirect URLs:** şunları ekleyin (örnek):
     - `http://localhost:3000/auth/callback`
     - `http://localhost:3000/update-password`
     - Üretimde tam HTTPS URL’leri

2. **E-posta onayı:** “Confirm email” açıksa kullanıcılar girişten önce e-postayı doğrular; kayıt sonrası gelen kutuyu kontrol etmeleri gerekir.

## Rotalar

| Yol | Açıklama |
|-----|----------|
| `/login` | E-posta / parola girişi |
| `/register` | Kayıt |
| `/forgot-password` | Sıfırlama e-postası |
| `/update-password` | E-postadaki bağlantı; yeni parola |
| `/auth/callback` | PKCE / e-posta doğrulama kodu değişimi |

Tasarım jetonlarının kaynağı: [`src/app/globals.css`](../src/app/globals.css).
