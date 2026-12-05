/** Schema and null rules — end of the prompt */
export const HARD_CONSTRAINT_LINES = [
  "=== HARD CONSTRAINT (contract) ===",
  "Stay inside the schema. Omit keys that are not in the schema.",
  "For word branch: every grammatical feature that does not apply to this lexeme or language must be JSON null at the nullable slot (morphology.parts, morphology.inflections, morphology.inflections[].aspect, genderInfo, tone, rootSystem when unknown).",
  "metadata.pos must be one of the allowed UdType strings only — no custom labels.",
  "Use UTF-16 code unit indices consistently with JavaScript string indexing if the prompt ever references spans (word branch focuses on whole token).",
  "REGISTER FIDELITY: vulgar/slang source must stay vulgar/slang in TARGET strings — never sanitize equivalents.",
] as const;
