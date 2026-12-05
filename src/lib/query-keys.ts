export const queryKeys = {
  settings: ["settings"] as const,
  profile: ["profile"] as const,
  dashboard: (refreshNonce: number) => ["dashboard", refreshNonce] as const,
  libraryEntries: (params: {
    sourceLang: string;
    statusFilter: "all" | "learning" | "mastered";
    sort: "newest" | "oldest";
    refreshNonce: number;
  }) =>
    [
      "library-entries",
      params.sourceLang,
      params.statusFilter,
      params.sort,
      params.refreshNonce,
    ] as const,
  libraryEntryDetail: (trackedEntryId: string) =>
    ["library-entry-detail", trackedEntryId] as const,
};
