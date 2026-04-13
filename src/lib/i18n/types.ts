import type { SupportedLocale } from "@/lib/i18n/config";
import type en from "@/lib/i18n/locales/en.json";

export type Dictionary = typeof en;

type DotPath<T> = T extends object
  ? {
      [K in Extract<keyof T, string>]: T[K] extends object
        ? `${K}.${DotPath<T[K]>}` | K
        : K;
    }[Extract<keyof T, string>]
  : never;

export type TranslateKey = DotPath<Dictionary>;
export type TranslateParams = Record<string, string | number>;

export type I18nContextValue = {
  locale: SupportedLocale;
  dictionary: Dictionary;
  setLocale: (locale: SupportedLocale) => void;
  t: (key: TranslateKey, params?: TranslateParams) => string;
};
