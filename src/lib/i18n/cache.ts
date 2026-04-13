import { isSupportedLocale, type SupportedLocale } from "@/lib/i18n/config";

export const UI_LOCALE_CACHE_KEY = "lingoflow.ui.locale";

function hasWindow() {
  return typeof window !== "undefined";
}

export function readCachedLocale(): SupportedLocale | null {
  if (!hasWindow()) return null;
  try {
    const raw = window.localStorage.getItem(UI_LOCALE_CACHE_KEY);
    if (raw == null || raw === "") return null;
    return isSupportedLocale(raw) ? raw : null;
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

