const PREFIX = "[youtube_subs]";

export function logYoutubeCueSetCache(args: {
  hit: boolean;
  videoId: string;
  sourceTrackKey?: string;
  mainMode?: string;
  mainLang?: string;
  secondaryMode?: string;
  secondaryLang?: string;
  cues?: number;
  reason?: string;
}): void {
  const status = args.hit ? "HIT" : "MISS";
  console.info(
    `${PREFIX} cache ${status} video_id=${args.videoId}` +
      (args.cues != null ? ` cues=${args.cues}` : "") +
      (args.reason ? ` (${args.reason})` : ""),
  );
  console.info(
    JSON.stringify({
      event: "youtube_subs_cache",
      status: status.toLowerCase(),
      video_id: args.videoId,
      source_track_key: args.sourceTrackKey,
      main_mode: args.mainMode,
      main_lang: args.mainLang,
      secondary_mode: args.secondaryMode,
      secondary_lang: args.secondaryLang,
      cues: args.cues,
      ...(args.reason ? { reason: args.reason } : {}),
    }),
  );
}

export function logYoutubeCueSetCacheUnavailable(reason?: string): void {
  const suffix = reason ? ` (${reason})` : "";
  console.info(`${PREFIX} cache unavailable — skip video cache${suffix}`);
}
