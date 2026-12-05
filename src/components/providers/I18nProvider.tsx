"use client";

import {
  DEFAULT_UI_LOCALE,
  getLocaleDirection,
  type SupportedLocale,
} from "@/lib/i18n/config";
import {
  readCachedLocale,
  writeCachedLocale,
} from "@/lib/i18n/cache";
import { dictionaries } from "@/lib/i18n/resources";
import type { I18nContextValue, TranslateKey } from "@/lib/i18n/types";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const I18nContext = createContext<I18nContextValue | null>(null);

function interpolate(template: string, vars?: Record<string, string | number>) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ""));
}

function getByPath(obj: unknown, key: string): string | undefined {
  let current: unknown = obj;
  for (const part of key.split(".")) {
    if (typeof current !== "object" || current === null) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : undefined;
}

export function I18nProvider({
  children,
  initialLocale = DEFAULT_UI_LOCALE,
}: {
  children: ReactNode;
  /** Read by the server from the `lingoflow_ui_locale` cookie; must match the client (hydration). */
  initialLocale?: SupportedLocale;
}) {
  const [locale, setLocaleState] = useState<SupportedLocale>(() => {
    if (initialLocale !== DEFAULT_UI_LOCALE) {
      return initialLocale;
    }
    const stored = readCachedLocale();
    return stored ?? initialLocale;
  });

  const dictionary = dictionaries[locale];

  useLayoutEffect(() => {
    const expected = initialLocale !== DEFAULT_UI_LOCALE ? initialLocale : locale;
    const stored = readCachedLocale();
    if (stored !== expected) {
      writeCachedLocale(expected);
    }
  }, [initialLocale, locale]);

  useEffect(() => {
    writeCachedLocale(locale);
  }, [locale]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = locale;
    document.documentElement.dir = getLocaleDirection(locale);
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => {
    return {
      locale,
      dictionary,
      setLocale: setLocaleState,
      t: (key: TranslateKey, vars) => {
        const template =
          getByPath(dictionary, key) ??
          getByPath(dictionaries[DEFAULT_UI_LOCALE], key) ??
          key;
        return interpolate(template, vars);
      },
    };
  }, [dictionary, locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n can only be used inside I18nProvider.");
  }
  return ctx;
}
