"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import { isSupportedLocale } from "@/lib/i18n/config";
import { useEffect } from "react";

export function ProfileI18nBridge() {
  const { locale, setLocale } = useI18n();
  const { profile } = useProfile();

  useEffect(() => {
    if (profile.loading || profile.error) return;
    if (!isSupportedLocale(profile.targetLanguage)) return;
    if (profile.targetLanguage !== locale) {
      setLocale(profile.targetLanguage);
    }
  }, [locale, profile.error, profile.loading, profile.targetLanguage, setLocale]);

  return null;
}
