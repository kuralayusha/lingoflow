export const DEFAULT_UI_LOCALE = "en" as const;

export const SUPPORTED_UI_LOCALES = [
  "en",
  "tr",
  "de",
  "fr",
  "es",
  "zh",
  "ja",
  "ko",
  "ar",
  "hi",
  "pl",
  "sv",
  "no",
  "da",
  "fi",
  "el",
  "he",
  "id",
  "ms",
  "th",
  "vi",
  "cs",
  "hu",
  "ro",
  "uk",
  "fa",
  "it",
  "pt",
  "nl",
  "ru",
  "fil",
  "bn",
  "ur",
  "sr",
  "sw",
  "am",
  "hr",
  "sl",
  "sk",
  "bs",
  "my",
  "km",
  "lo",
] as const;

export type SupportedLocale = (typeof SUPPORTED_UI_LOCALES)[number];
export type LocaleDirection = "ltr" | "rtl";

export function isSupportedLocale(value: string): value is SupportedLocale {
  return SUPPORTED_UI_LOCALES.includes(value as SupportedLocale);
}

export function resolveUiLocale(value: string | null | undefined): SupportedLocale {
  return value && isSupportedLocale(value) ? value : DEFAULT_UI_LOCALE;
}

export function getLocaleDirection(locale: SupportedLocale): LocaleDirection {
  return locale === "ar" || locale === "he" || locale === "fa" || locale === "ur"
    ? "rtl"
    : "ltr";
}
