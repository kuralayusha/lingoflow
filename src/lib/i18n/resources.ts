import en from "@/lib/i18n/locales/en.json";
import tr from "@/lib/i18n/locales/tr.json";
import de from "@/lib/i18n/locales/de.json";
import fr from "@/lib/i18n/locales/fr.json";
import es from "@/lib/i18n/locales/es.json";
import ar from "@/lib/i18n/locales/ar.json";
import type { SupportedLocale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/types";

export const dictionaries: Record<SupportedLocale, Dictionary> = {
  en: en as Dictionary,
  tr: tr as Dictionary,
  de: de as Dictionary,
  fr: fr as Dictionary,
  es: es as Dictionary,
  ar: ar as Dictionary,
};

