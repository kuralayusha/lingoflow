/** Supabase Auth hata metinlerini kısaca Türkçeleştirir. */
export function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "E-posta veya parola hatalı.";
  if (m.includes("user already registered"))
    return "Bu e-posta ile zaten bir hesap var.";
  if (m.includes("email not confirmed"))
    return "E-posta adresinizi doğrulamanız gerekiyor.";
  if (m.includes("password should be at least"))
    return "Parola çok kısa; daha uzun bir parola seçin.";
  if (m.includes("invalid email"))
    return "Geçerli bir e-posta adresi girin.";
  if (m.includes("unable to validate email"))
    return "E-posta doğrulanamadı. Adresi kontrol edin.";
  if (m.includes("signup_disabled") || m.includes("signups not allowed"))
    return "Yeni kayıtlar şu an kapalı.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Çok fazla deneme yapıldı. Lütfen bir süre sonra tekrar deneyin.";
  if (m.includes("network") || m.includes("fetch"))
    return "Bağlantı sorunu. İnternetinizi kontrol edip tekrar deneyin.";
  return message;
}
