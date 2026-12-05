import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClient } from "@/lib/supabase/admin";

const SETTINGS_ROW_ID = 1;

const PROFILE_NAME_MAX = 80;

/** When there is no profile or name: the local part of the email. */
export function defaultNameFromEmail(email: string): string {
  const local = email.split("@")[0]?.trim() ?? "";
  if (!local) return "User";
  return local.slice(0, PROFILE_NAME_MAX);
}

export class SupabaseNotConfiguredError extends Error {
  readonly code = "SUPABASE_NOT_CONFIGURED" as const;
  constructor() {
    super("Supabase environment variables are not set");
    this.name = "SupabaseNotConfiguredError";
  }
}

/**
 * Last-resort target language (`app_settings.target_language`).
 *
 * The `app_settings` table is **deprecated** — for signed-in users use
 * `translate_profiles.preferred_language` first; this function is only a fallback.
 */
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

/** Writes `app_settings` (deprecated). New logic should use the profile `preferred_language`. */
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
  name: string;
  /** IANA (e.g. Europe/Berlin); calendar day for charts. */
  timezone: string;
  /** ISO 639-1; null = automatic source language detection */
  source_language: string | null;
  /** Whether a word translation creates a translate_user_tracked_words row automatically */
  auto_add_to_library: boolean;
};

/** translate_profile_stats: one row per user (tracked count, mastery total). */
export type LangMixJsonEntry = { lang: string; percent: number };

export type TranslateProfileStatsRow = {
  user_id: string;
  tracked_words_count: number;
  mastery_sum: number;
  /** Percentages ordered by translation frequency (jsonb); null = none yet */
  source_lang_percentage: unknown;
  /** From tracked words: up to 3 source languages, percentages summing to ~100 */
  source_lang_mix: LangMixJsonEntry[] | unknown;
  /** Same logic for target languages */
  target_lang_mix: LangMixJsonEntry[] | unknown;
};

export async function fetchTranslateProfileRow(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ data: TranslateProfileRow | null; error: Error | null }> {
  const { data, error } = await supabase
    .from("translate_profiles")
    .select(
      "id, email, preferred_language, name, timezone, source_language, auto_add_to_library",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    return { data: null, error: new Error(error.message) };
  }
  const row = data as
    | (Omit<
        TranslateProfileRow,
        "timezone" | "source_language" | "auto_add_to_library"
      > & {
        timezone?: string;
        source_language?: string | null;
        auto_add_to_library?: boolean;
      })
    | null;
  if (row && row.timezone === undefined) {
    (row as TranslateProfileRow).timezone = "UTC";
  }
  if (row && row.source_language === undefined) {
    (row as TranslateProfileRow).source_language = null;
  }
  if (row && row.auto_add_to_library === undefined) {
    (row as TranslateProfileRow).auto_add_to_library = true;
  }
  return { data: row as TranslateProfileRow | null, error: null };
}

export async function fetchTranslateProfileStatsRow(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ data: TranslateProfileStatsRow | null; error: Error | null }> {
  const { data, error } = await supabase
    .from("translate_profile_stats")
    .select(
      "user_id, tracked_words_count, mastery_sum, source_lang_percentage, source_lang_mix, target_lang_mix",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return { data: null, error: new Error(error.message) };
  }
  return { data: data as TranslateProfileStatsRow | null, error: null };
}

/** Creates an empty stats row (migration RPC; bypasses RLS). */
export async function ensureTranslateProfileStats(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc("ensure_translate_profile_stats", {
    p_user_id: userId,
  });
  return { error: error ? new Error(error.message) : null };
}

export async function upsertTranslateProfileRow(
  supabase: SupabaseClient,
  row: {
    id: string;
    email: string;
    preferred_language: string;
    name: string;
    timezone?: string;
    source_language?: string | null;
    auto_add_to_library?: boolean;
  },
): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("translate_profiles").upsert(
    {
      id: row.id,
      email: row.email,
      preferred_language: row.preferred_language,
      name: row.name,
      timezone: row.timezone ?? "UTC",
      source_language: row.source_language ?? null,
      ...(row.auto_add_to_library !== undefined
        ? { auto_add_to_library: row.auto_add_to_library }
        : {}),
    },
    { onConflict: "id" },
  );
  return { error: error ? new Error(error.message) : null };
}

/**
 * Creates the translate_profiles row if missing (first sign-in / old account).
 * Name: local part of the email (or the metadata name).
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
    timezone: "UTC",
  });
  if (up.error) return { created: false, error: up.error };

  const stats = await ensureTranslateProfileStats(supabase, user.id);
  if (stats.error) return { created: false, error: stats.error };

  return { created: true, error: null };
}

/** Creates the stats row through the RPC if missing, then reads it again. */
export async function fetchTranslateProfileStatsWithEnsure(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ data: TranslateProfileStatsRow | null; error: Error | null }> {
  let { data, error } = await fetchTranslateProfileStatsRow(supabase, userId);
  if (error) return { data: null, error };
  if (!data) {
    const ens = await ensureTranslateProfileStats(supabase, userId);
    if (ens.error) return { data: null, error: ens.error };
    ({ data, error } = await fetchTranslateProfileStatsRow(supabase, userId));
    if (error) return { data: null, error };
  }
  return { data, error: null };
}

/** Settings / dashboard: missing table or PostgREST schema cache errors. */
export function isMissingTranslateTableError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  const lower = msg.toLowerCase();
  return (
    (msg.includes("relation") && lower.includes("does not exist")) ||
    msg.includes("42P01") ||
    lower.includes("pgrst205") ||
    lower.includes("schema cache") ||
    ((lower.includes("translate_profiles") ||
      lower.includes("translate_profile_stats")) &&
      (lower.includes("not find") || lower.includes("could not find")))
  );
}

function isPermissionOrRlsError(e: unknown): boolean {
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
  return (
    msg.includes("permission denied") ||
    msg.includes("row-level security") ||
    msg.includes("rls") ||
    msg.includes("42501")
  );
}

export function isRecoverableTranslateTableError(e: unknown): boolean {
  return isMissingTranslateTableError(e) || isPermissionOrRlsError(e);
}
