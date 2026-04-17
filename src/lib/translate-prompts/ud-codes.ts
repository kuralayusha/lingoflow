/** UD-üst kümesi: AI çıktısı yalnızca bu kodlardan biri olabilir. */
export const ALLOWED_UD_TYPES = [
  "NOUN",
  "VERB",
  "ADJ",
  "ADV",
  "PRON",
  "DET",
  "ADP",
  "AUX",
  "CONJ",
  "SCONJ",
  "PART",
  "PUNCT",
  "SYM",
  "X",
] as const;

export type UdType = (typeof ALLOWED_UD_TYPES)[number];

const UD_SET = new Set<string>(ALLOWED_UD_TYPES);

export function isUdType(s: string): s is UdType {
  return UD_SET.has(s);
}

export function udTypesConstraintText(): string {
  return `[${ALLOWED_UD_TYPES.join(", ")}]`;
}
