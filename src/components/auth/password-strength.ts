/** Form doğrulaması: minimum uzunluk (Supabase ile uyumlu). */
export const PASSWORD_MIN_LENGTH = 6;

export type StrengthLabel = "Zayıf" | "Orta" | "İyi" | "Güçlü";

/**
 * 5 kriter (her biri 0 veya 1 puan), toplam 0–5:
 * 1) En az 8 karakter (kayıtta min 6 kabul; güç için eşik 8)
 * 2) En az bir küçük harf (a–z)
 * 3) En az bir büyük harf (A–Z)
 * 4) En az bir rakam
 * 5) En az bir özel karakter (harf/rakam dışı)
 */
export function passwordStrengthScore(password: string): 0 | 1 | 2 | 3 | 4 | 5 {
  if (!password) return 0;
  let n = 0;
  if (password.length >= 8) n++;
  if (/[a-z]/.test(password)) n++;
  if (/[A-Z]/.test(password)) n++;
  if (/\d/.test(password)) n++;
  if (/[^a-zA-Z0-9]/.test(password)) n++;
  return n as 0 | 1 | 2 | 3 | 4 | 5;
}

/**
 * Skor → etiket: 1/5 zayıf, 5/5 güçlü; ara değerler orta/iyi.
 */
/** Yalnızca skor 1–5 için kullanın; boş alan için UI’da "—" gösterin. */
export function strengthLabel(score: 1 | 2 | 3 | 4 | 5): StrengthLabel {
  if (score === 1) return "Zayıf";
  if (score <= 3) return "Orta";
  if (score === 4) return "İyi";
  return "Güçlü";
}

/** Dolu çubukların rengi (1=kırmızı … 5=yeşil). */
export function strengthBarFilledClass(score: number): string {
  if (score <= 1)
    return "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.45)]";
  if (score === 2)
    return "bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.4)]";
  if (score === 3)
    return "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.4)]";
  if (score === 4)
    return "bg-lime-500 shadow-[0_0_10px_rgba(132,204,22,0.4)]";
  return "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.45)]";
}

export function strengthLabelClass(score: number): string {
  if (score === 0) return "text-on-surface-variant";
  if (score === 1) return "text-red-400";
  if (score === 2) return "text-orange-400";
  if (score === 3) return "text-amber-400";
  if (score === 4) return "text-lime-400";
  return "text-emerald-400";
}
