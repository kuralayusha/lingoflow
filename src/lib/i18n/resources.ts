import en from "@/lib/i18n/locales/en.json";
import tr from "@/lib/i18n/locales/tr.json";
import de from "@/lib/i18n/locales/de.json";
import fr from "@/lib/i18n/locales/fr.json";
import es from "@/lib/i18n/locales/es.json";
import ar from "@/lib/i18n/locales/ar.json";
import it from "@/lib/i18n/locales/it.json";
import pt from "@/lib/i18n/locales/pt.json";
import nl from "@/lib/i18n/locales/nl.json";
import ru from "@/lib/i18n/locales/ru.json";
import ko from "@/lib/i18n/locales/ko.json";
import hi from "@/lib/i18n/locales/hi.json";
import pl from "@/lib/i18n/locales/pl.json";
import sv from "@/lib/i18n/locales/sv.json";
import no from "@/lib/i18n/locales/no.json";
import type { SupportedLocale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/types";

export const dictionaries: Record<SupportedLocale, Dictionary> = {
  en: en as Dictionary,
  tr: tr as Dictionary,
  de: de as Dictionary,
  fr: fr as Dictionary,
  es: es as Dictionary,
  ar: ar as Dictionary,
  it: it as Dictionary,
  pt: pt as Dictionary,
  nl: nl as Dictionary,
  ru: ru as Dictionary,
  ko: ko as Dictionary,
  hi: hi as Dictionary,
  pl: pl as Dictionary,
  sv: sv as Dictionary,
  no: no as Dictionary,
};

