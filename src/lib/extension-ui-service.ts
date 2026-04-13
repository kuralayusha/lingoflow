import {
  DEFAULT_EXTENSION_UI,
  mergeExtensionUi,
  type ExtensionUiLabels,
} from "@/lib/extension-ui";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * Load locale-specific UI strings from Supabase; merge with English defaults.
 * Returns defaults if Supabase is off, table missing, or row missing.
 */
export async function getExtensionUiStrings(
  locale: string,
): Promise<ExtensionUiLabels> {
  const supabase = getAdminClient();
  if (!supabase) return { ...DEFAULT_EXTENSION_UI };

  const { data, error } = await supabase
    .from("extension_ui")
    .select("strings")
    .eq("locale", locale)
    .maybeSingle();

  if (error) throw error;
  if (!data?.strings) return { ...DEFAULT_EXTENSION_UI };
  return mergeExtensionUi(data.strings);
}
