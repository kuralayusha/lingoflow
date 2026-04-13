"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { readCachedLocale } from "@/lib/i18n/cache";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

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
  const [profile, setProfile] = useState<ProfileState>(() => {
    const cached = readCachedLocale();
    return cached ? { ...initial, targetLanguage: cached } : initial;
  });
  const setTargetLanguageLocal = useCallback((targetLanguage: string) => {
    setProfile((prev) => ({ ...prev, targetLanguage }));
  }, []);

  const refresh = useCallback(async () => {
    setProfile((p) => ({ ...p, loading: true, error: null }));
    try {
      const r = await fetch("/api/settings", { credentials: "include" });
      const d = (await r.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        error?: string;
        targetLanguage?: string;
        email?: string;
        name?: string;
        rankPoint?: number;
        timezone?: string;
      };
      if (!r.ok || !d.ok) {
        setProfile({
          ...initial,
          loading: false,
          error:
            typeof d.error === "string" ? d.error : t("profile.errors.loadFailed"),
        });
        return;
      }
      if (!d.authenticated) {
        setProfile({
          ...initial,
          loading: false,
          targetLanguage: d.targetLanguage ?? "en",
          timeZone: "UTC",
        });
        return;
      }
      const name = typeof d.name === "string" ? d.name : "";
      const display = name.trim() || t("profile.defaultDisplayName");
      const timeZone =
        typeof d.timezone === "string" && d.timezone.trim() !== ""
          ? d.timezone.trim()
          : "UTC";
      setProfile({
        loading: false,
        error: null,
        displayName: display,
        email: typeof d.email === "string" ? d.email : null,
        rankPoint: typeof d.rankPoint === "number" ? d.rankPoint : 0,
        name,
        targetLanguage: d.targetLanguage ?? "en",
        timeZone,
      });
    } catch {
      setProfile({
        ...initial,
        loading: false,
        error: t("profile.errors.network"),
      });
    }
  }, [t]);

  useEffect(() => {
    void Promise.resolve().then(() => refresh());
  }, [refresh]);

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
    void fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ timezone: clientTz }),
    }).then((res) => {
      if (res.ok) {
        setProfile((p) => ({ ...p, timeZone: clientTz }));
      }
    });
  }, [profile.loading, profile.error, profile.email, profile.timeZone]);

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
