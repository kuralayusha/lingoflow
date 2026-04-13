/** Fixed target language list (ISO-style codes); labels in English for UI. */
export const LANGUAGE_OPTIONS = [
  { code: "tr", label: "Turkish" },
  { code: "en", label: "English" },
  { code: "bg", label: "Bulgarian" },
  { code: "hr", label: "Croatian" },
  { code: "de", label: "German" },
  { code: "et", label: "Estonian" },
  { code: "ga", label: "Irish" },
  { code: "fr", label: "French" },
  { code: "es", label: "Spanish" },
  { code: "it", label: "Italian" },
  { code: "lv", label: "Latvian" },
  { code: "lt", label: "Lithuanian" },
  { code: "mt", label: "Maltese" },
  { code: "pt", label: "Portuguese" },
  { code: "nl", label: "Dutch" },
  { code: "ru", label: "Russian" },
  { code: "sk", label: "Slovak" },
  { code: "sl", label: "Slovenian" },
  { code: "zh", label: "Chinese (Simplified)" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "ar", label: "Arabic" },
  { code: "hi", label: "Hindi" },
  { code: "pl", label: "Polish" },
  { code: "sv", label: "Swedish" },
  { code: "no", label: "Norwegian" },
  { code: "da", label: "Danish" },
  { code: "fi", label: "Finnish" },
  { code: "el", label: "Greek" },
  { code: "he", label: "Hebrew" },
  { code: "id", label: "Indonesian" },
  { code: "ms", label: "Malay" },
  { code: "th", label: "Thai" },
  { code: "vi", label: "Vietnamese" },
  { code: "cs", label: "Czech" },
  { code: "hu", label: "Hungarian" },
  { code: "ro", label: "Romanian" },
  { code: "uk", label: "Ukrainian" },
  { code: "fa", label: "Persian (Farsi)" },
  { code: "fil", label: "Filipino" },
  { code: "bn", label: "Bengali" },
  { code: "ur", label: "Urdu" },
  { code: "sr", label: "Serbian" },
  { code: "sw", label: "Swahili" },
  { code: "am", label: "Amharic" },
] as const;

export type LanguageCode = (typeof LANGUAGE_OPTIONS)[number]["code"];

const codes = new Set<string>(LANGUAGE_OPTIONS.map((l) => l.code));

export function isAllowedLanguage(code: string): code is LanguageCode {
  return codes.has(code);
}
