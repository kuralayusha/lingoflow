import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClient } from "@/lib/supabase/admin";

const SETTINGS_ROW_ID = 1;

const PROFILE_NAME_MAX = 80;

/** Profil yokken veya ad boşken: e-postanın @ öncesi (local-part). */
export function defaultNameFromEmail(email: string): string {
  const local = email.split("@")[0]?.trim() ?? "";
  if (!local) return "Kullanıcı";
  return local.slice(0, PROFILE_NAME_MAX);
}

export class SupabaseNotConfiguredError extends Error {
  readonly code = "SUPABASE_NOT_CONFIGURED" as const;
  constructor() {
    super("Supabase environment variables are not set");
    this.name = "SupabaseNotConfiguredError";
  }
}

/** Service role ile global satır (extension / translate API yedek dil kaynağı). */
export async function getTargetLanguage(): Promise<string | null> {
  const supabase = getAdminClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("app_settings")
    .select("target_language")
    .eq("id", SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) throw error;
  return data?.target_language ?? null;
}

export async function setTargetLanguage(targetLanguage: string): Promise<void> {
  const supabase = getAdminClient();
  if (!supabase) throw new SupabaseNotConfiguredError();

  const { error } = await supabase.from("app_settings").upsert(
    {
      id: SETTINGS_ROW_ID,
      target_language: targetLanguage,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) throw error;
}

export type TranslateProfileRow = {
  id: string;
  email: string;
  preferred_language: string;
  rank_point: number;
  name: string;
};

export async function fetchTranslateProfileRow(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ data: TranslateProfileRow | null; error: Error | null }> {
  const { data, error } = await supabase
    .from("translate_profiles")
    .select("id, email, preferred_language, rank_point, name")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    return { data: null, error: new Error(error.message) };
  }
  return { data: data as TranslateProfileRow | null, error: null };
}

export async function upsertTranslateProfileRow(
  supabase: SupabaseClient,
  row: {
    id: string;
    email: string;
    preferred_language: string;
    name: string;
  },
): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("translate_profiles").upsert(
    {
      id: row.id,
      email: row.email,
      preferred_language: row.preferred_language,
      name: row.name,
    },
    { onConflict: "id" },
  );
  return { error: error ? new Error(error.message) : null };
}

/**
 * translate_profiles satırı yoksa oluşturur (ilk giriş / eski hesap edge case).
 * İsim: e-postanın @ öncesi (veya metadata adı).
 */
export async function ensureTranslateProfileForUser(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null },
): Promise<{ created: boolean; error: Error | null }> {
  const existing = await fetchTranslateProfileRow(supabase, user.id);
  if (existing.error) return { created: false, error: existing.error };
  if (existing.data) return { created: false, error: null };

  const email = user.email ?? "";
  const name = defaultNameFromEmail(email);
  const up = await upsertTranslateProfileRow(supabase, {
    id: user.id,
    email,
    preferred_language: "en",
    name,
  });
  if (up.error) return { created: false, error: up.error };
  return { created: true, error: null };
}
