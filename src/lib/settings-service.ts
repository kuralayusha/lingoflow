import { getAdminClient } from "@/lib/supabase/admin";

const SETTINGS_ROW_ID = 1;

export class SupabaseNotConfiguredError extends Error {
  readonly code = "SUPABASE_NOT_CONFIGURED" as const;
  constructor() {
    super("Supabase environment variables are not set");
    this.name = "SupabaseNotConfiguredError";
  }
}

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
