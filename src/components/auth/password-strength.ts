/** Form validation: minimum length (compatible with Supabase). */
export const PASSWORD_MIN_LENGTH = 6;

export type StrengthLabel = "Weak" | "Fair" | "Good" | "Strong";

/**
 * 5 criteria (0 or 1 point each), total 0–5:
 * 1) At least 8 characters (sign-up accepts 6; strength threshold is 8)
 * 2) At least one lowercase letter (a–z)
 * 3) At least one uppercase letter (A–Z)
 * 4) At least one digit
 * 5) At least one special character (not a letter or digit)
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
 * Score → label: 1/5 weak, 5/5 strong; fair/good in between.
 */
/** Use only for scores 1–5; show "—" in the UI for an empty field. */
export function strengthLabel(score: 1 | 2 | 3 | 4 | 5): StrengthLabel {
  if (score === 1) return "Weak";
  if (score <= 3) return "Fair";
  if (score === 4) return "Good";
  return "Strong";
}

/** Color of filled bars (1=red … 5=green). */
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
