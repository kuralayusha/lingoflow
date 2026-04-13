export const DEFAULT_UI_LOCALE = "en" as const;

export const SUPPORTED_UI_LOCALES = ["en", "tr"] as const;

export type SupportedLocale = (typeof SUPPORTED_UI_LOCALES)[number];

export function isSupportedLocale(value: string): value is SupportedLocale {
  return SUPPORTED_UI_LOCALES.includes(value as SupportedLocale);
}
