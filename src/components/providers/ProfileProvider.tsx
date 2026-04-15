"use client";

import { useSettingsQuery } from "@/hooks/use-settings-query";
import { useI18n } from "@/components/providers/I18nProvider";
import { readCachedLocale } from "@/lib/i18n/cache";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { patchSettings } from "@/lib/client-api";
import { queryKeys } from "@/lib/query-keys";

export type ProfileState = {
  loading: boolean;
  error: string | null;
  displayName: string;
  email: string | null;
  rankPoint: number;
  /** Profildeki görünen ad (tek alan) */
  name: string;
  targetLanguage: string;
  /** IANA; streak / günlük grafik için takvim günü */
  timeZone: string;
};

const initial: ProfileState = {
  loading: true,
  error: null,
  displayName: "",
  email: null,
  rankPoint: 0,
  name: "",
  targetLanguage: "en",
  timeZone: "UTC",
};

const ProfileContext = createContext<{
  profile: ProfileState;
  refresh: () => Promise<void>;
  setTargetLanguageLocal: (targetLanguage: string) => void;
} | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [localTargetLanguage, setLocalTargetLanguage] = useState<string | null>(null);
  const [cachedInitialTargetLanguage] = useState<string | null>(() => {
    const cached = readCachedLocale();
    return cached ?? null;
  });
  const settingsQuery = useSettingsQuery();

  const profile = useMemo<ProfileState>(() => {
    if (settingsQuery.isPending) {
      return {
        ...initial,
        targetLanguage: localTargetLanguage ?? cachedInitialTargetLanguage ?? "en",
      };
    }

    if (settingsQuery.isError || !settingsQuery.data) {
      return {
        ...initial,
        loading: false,
        targetLanguage: localTargetLanguage ?? cachedInitialTargetLanguage ?? "en",
        error: t("profile.errors.loadFailed"),
      };
    }

    const d = settingsQuery.data;
    const resolvedTargetLanguage =
      localTargetLanguage ?? d.targetLanguage ?? cachedInitialTargetLanguage ?? "en";

    if (!d.authenticated) {
      return {
        ...initial,
        loading: false,
        targetLanguage: resolvedTargetLanguage,
      };
    }

    const name = typeof d.name === "string" ? d.name : "";
    const display = name.trim() || t("profile.defaultDisplayName");
    const timeZone =
      typeof d.timezone === "string" && d.timezone.trim() !== ""
        ? d.timezone.trim()
        : "UTC";

    return {
      loading: false,
      error: null,
      displayName: display,
      email: typeof d.email === "string" ? d.email : null,
      rankPoint: typeof d.rankPoint === "number" ? d.rankPoint : 0,
      name,
      targetLanguage: resolvedTargetLanguage,
      timeZone,
    };
  }, [
    settingsQuery.isPending,
    settingsQuery.isError,
    settingsQuery.data,
    localTargetLanguage,
    cachedInitialTargetLanguage,
    t,
  ]);

  const setTargetLanguageLocal = useCallback((targetLanguage: string) => {
    setLocalTargetLanguage(targetLanguage);
  }, []);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
  }, [queryClient]);

  /** Tarayıcı IANA dilimi ile sunucu profili eşitlensin (gece yarısı takvim günü). */
  useEffect(() => {
    if (profile.loading || profile.error || !profile.email) return;
    let clientTz: string;
    try {
      clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (!clientTz || clientTz === profile.timeZone) return;
    void patchSettings({ timezone: clientTz })
      .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.settings }))
      .catch(() => {});
  }, [
    profile.loading,
    profile.error,
    profile.email,
    profile.timeZone,
    queryClient,
  ]);

  return (
    <ProfileContext.Provider value={{ profile, refresh, setTargetLanguageLocal }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error("useProfile yalnızca ProfileProvider içinde kullanılabilir.");
  }
  return ctx;
}
