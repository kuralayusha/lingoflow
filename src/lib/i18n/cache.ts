import { isSupportedLocale, type SupportedLocale } from "@/lib/i18n/config";

export const UI_LOCALE_CACHE_KEY = "lingoflow.ui.locale";

/** Sunucunun ilk HTML’de doğru sözlüğü seçmesi için (F5 sıçramasını önler). */
export const UI_LOCALE_COOKIE_NAME = "lingoflow_ui_locale";

const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365;

function hasWindow() {
  return typeof window !== "undefined";
}

function writeBrowserLocaleCookie(locale: SupportedLocale): void {
  if (!hasWindow()) return;
  try {
    document.cookie = `${UI_LOCALE_COOKIE_NAME}=${encodeURIComponent(locale)};path=/;max-age=${COOKIE_MAX_AGE_SEC};SameSite=Lax`;
  } catch {
    // ignore
  }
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
    writeBrowserLocaleCookie(locale);
  } catch {}
}

