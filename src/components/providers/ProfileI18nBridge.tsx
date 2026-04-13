"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import { resolveUiLocale } from "@/lib/i18n/config";
import { useEffect } from "react";

export function ProfileI18nBridge() {
  const { locale, setLocale } = useI18n();
  const { profile } = useProfile();

  useEffect(() => {
    if (profile.loading || profile.error) return;
    const resolved = resolveUiLocale(profile.targetLanguage);
    if (resolved !== locale) {
      setLocale(resolved);
    }
  }, [locale, profile.error, profile.loading, profile.targetLanguage, setLocale]);

  return null;
}
