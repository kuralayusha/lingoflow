import en from "@/lib/i18n/locales/en.json";
import tr from "@/lib/i18n/locales/tr.json";
import type { SupportedLocale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/types";

export const dictionaries: Record<SupportedLocale, Dictionary> = {
  en: en as Dictionary,
  tr: tr as Dictionary,
};

