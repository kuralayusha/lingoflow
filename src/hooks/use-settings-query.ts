"use client";

import { useQuery } from "@tanstack/react-query";
import { getSettings, type SettingsPayload } from "@/lib/client-api";
import { queryKeys } from "@/lib/query-keys";

export function useSettingsQuery() {
  return useQuery<SettingsPayload>({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
  });
}
