import { createHash } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeForFingerprint } from "@/lib/translate-analysis-store";

export type YtCueSourceInput = {
  startMs: number;
  durationMs: number;
  text: string;
};

export type YtCachedCue = {
  startMs: number;
  endMs: number;
  main: string;
  secondary: string;
};

export type YtCueSetPayload = {
  cues: YtCachedCue[];
};

export type YtCueSetLookupKey = {
  videoId: string;
  sourceTrackKey: string;
  sourceTrackLang: string;
  mainMode: "original" | "lang";
  mainLang: string;
  secondaryMode: "off" | "original" | "lang";
  secondaryLang: string;
  sourceCuesHash: string;
};

function normLang(code: string): string {
  return code.trim().toLowerCase().replace("_", "-").slice(0, 16);
}

/** Stable hash over cue timing + text so track edits invalidate cache. */
export function youtubeSourceCuesHash(cues: YtCueSourceInput[]): string {
  const lines = cues.map((c) => {
    const start = Number.isFinite(c.startMs) ? Math.round(c.startMs) : 0;
    const dur = Number.isFinite(c.durationMs) ? Math.round(c.durationMs) : 0;
    const text = normalizeForFingerprint(c.text ?? "");
    return `${start}|${dur}|${text}`;
  });
  return createHash("sha256").update(lines.join("\n"), "utf8").digest("hex");
}

export function normalizeYtCueSetKey(
  key: Omit<YtCueSetLookupKey, "sourceCuesHash"> & {
    sourceCuesHash: string;
  },
): YtCueSetLookupKey {
  return {
    videoId: key.videoId.trim().slice(0, 32),
    sourceTrackKey: key.sourceTrackKey.trim().slice(0, 120),
    sourceTrackLang: normLang(key.sourceTrackLang),
    mainMode: key.mainMode,
    mainLang: normLang(key.mainLang),
    secondaryMode: key.secondaryMode,
    secondaryLang:
      key.secondaryMode === "off" ? "" : normLang(key.secondaryLang || ""),
    sourceCuesHash: key.sourceCuesHash.trim().toLowerCase(),
  };
}

function isCuePayload(value: unknown): value is YtCueSetPayload {
  if (!value || typeof value !== "object") return false;
  const cues = (value as { cues?: unknown }).cues;
  if (!Array.isArray(cues) || cues.length === 0) return false;
  for (const c of cues) {
    if (!c || typeof c !== "object") return false;
    const row = c as Record<string, unknown>;
    if (typeof row.startMs !== "number" || typeof row.endMs !== "number") {
      return false;
    }
    if (typeof row.main !== "string") return false;
    if (typeof row.secondary !== "string") return false;
  }
  return true;
}

export async function lookupYoutubeCueSet(
  admin: SupabaseClient,
  key: YtCueSetLookupKey,
): Promise<YtCueSetPayload | null> {
  const k = normalizeYtCueSetKey(key);
  if (k.sourceCuesHash.length !== 64) return null;

  const { data, error } = await admin
    .from("translate_youtube_cue_sets")
    .select("payload")
    .eq("video_id", k.videoId)
    .eq("source_track_key", k.sourceTrackKey)
    .eq("main_mode", k.mainMode)
    .eq("main_lang", k.mainLang)
    .eq("secondary_mode", k.secondaryMode)
    .eq("secondary_lang", k.secondaryLang)
    .eq("source_cues_hash", k.sourceCuesHash)
    .maybeSingle();

  if (error) {
    throw new Error(
      error.message || error.code || "translate_youtube_cue_sets lookup failed",
    );
  }
  if (!data || !isCuePayload(data.payload)) return null;
  return data.payload;
}

export async function upsertYoutubeCueSet(
  admin: SupabaseClient,
  key: YtCueSetLookupKey,
  payload: YtCueSetPayload,
): Promise<void> {
  const k = normalizeYtCueSetKey(key);
  if (k.sourceCuesHash.length !== 64) return;
  if (!isCuePayload(payload)) return;

  await admin.from("translate_youtube_cue_sets").upsert(
    {
      video_id: k.videoId,
      source_track_key: k.sourceTrackKey,
      source_track_lang: k.sourceTrackLang,
      main_mode: k.mainMode,
      main_lang: k.mainLang,
      secondary_mode: k.secondaryMode,
      secondary_lang: k.secondaryLang,
      source_cues_hash: k.sourceCuesHash,
      payload,
      updated_at: new Date().toISOString(),
    },
    {
      onConflict:
        "video_id,source_track_key,main_mode,main_lang,secondary_mode,secondary_lang,source_cues_hash",
      ignoreDuplicates: false,
    },
  );
}
