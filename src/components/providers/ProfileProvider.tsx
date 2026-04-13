"use client";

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
};

const initial: ProfileState = {
  loading: true,
  error: null,
  displayName: "",
  email: null,
  rankPoint: 0,
  name: "",
  targetLanguage: "en",
};

const ProfileContext = createContext<{
  profile: ProfileState;
  refresh: () => Promise<void>;
  setTargetLanguageLocal: (targetLanguage: string) => void;
} | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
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
      };
      if (!r.ok || !d.ok) {
        setProfile({
          ...initial,
          loading: false,
          error:
            typeof d.error === "string" ? d.error : "Profil yüklenemedi.",
        });
        return;
      }
      if (!d.authenticated) {
        setProfile({
          ...initial,
          loading: false,
          targetLanguage: d.targetLanguage ?? "en",
        });
        return;
      }
      const name = typeof d.name === "string" ? d.name : "";
      const display = name.trim() || "Kullanıcı";
      setProfile({
        loading: false,
        error: null,
        displayName: display,
        email: typeof d.email === "string" ? d.email : null,
        rankPoint: typeof d.rankPoint === "number" ? d.rankPoint : 0,
        name,
        targetLanguage: d.targetLanguage ?? "en",
      });
    } catch {
      setProfile({
        ...initial,
        loading: false,
        error: "Ağ hatası.",
      });
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refresh());
  }, [refresh]);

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
