import type { SupportedLocale } from "@/lib/i18n/config";

export const UI_LOCALE_CACHE_KEY = "lingoflow.ui.locale";

function hasWindow() {
  return typeof window !== "undefined";
}

export function readCachedLocale(): SupportedLocale | null {
  if (!hasWindow()) return null;
  try {
    const raw = window.localStorage.getItem(UI_LOCALE_CACHE_KEY);
    return raw === "tr" || raw === "en" ? raw : null;
  } catch {
    return null;
  }
}

export function writeCachedLocale(locale: SupportedLocale): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(UI_LOCALE_CACHE_KEY, locale);
  } catch {}
}

