import {
  withApiAccessLog,
} from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { getAdminClient } from "@/lib/supabase/admin";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import {
  lookupYoutubeCueSet,
  normalizeYtCueSetKey,
  upsertYoutubeCueSet,
  youtubeSourceCuesHash,
  type YtCachedCue,
  type YtCueSourceInput,
  type YtCueSetLookupKey,
} from "@/lib/translate-youtube-subs/cache";
import {
  logYoutubeCueSetCache,
  logYoutubeCueSetCacheUnavailable,
} from "@/lib/translate-youtube-subs/log";
import { NextResponse } from "next/server";

const MAX_CUES = 400;

async function handleOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

function parseModes(body: Record<string, unknown>): {
  mainMode: "original" | "lang";
  mainLang: string;
  secondaryMode: "off" | "original" | "lang";
  secondaryLang: string;
} | null {
  const mainMode = body.mainMode;
  const secondaryMode = body.secondaryMode;
  if (mainMode !== "original" && mainMode !== "lang") return null;
  if (
    secondaryMode !== "off" &&
    secondaryMode !== "original" &&
    secondaryMode !== "lang"
  ) {
    return null;
  }
  const mainLang =
    typeof body.mainLang === "string" ? body.mainLang.trim() : "";
  const secondaryLang =
    typeof body.secondaryLang === "string" ? body.secondaryLang.trim() : "";
  if (mainLang.length < 2) return null;
  if (secondaryMode !== "off" && secondaryLang.length < 2) return null;
  return {
    mainMode,
    mainLang,
    secondaryMode,
    secondaryLang: secondaryMode === "off" ? "" : secondaryLang,
  };
}

function parseSourceCues(raw: unknown): YtCueSourceInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_CUES) {
    return null;
  }
  const out: YtCueSourceInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const startMs = Number(row.startMs);
    const durationMs = Number(row.durationMs ?? 0);
    const text = typeof row.text === "string" ? row.text : "";
    if (!Number.isFinite(startMs) || !text.trim()) return null;
    out.push({
      startMs,
      durationMs: Number.isFinite(durationMs) ? durationMs : 0,
      text,
    });
  }
  return out;
}

function parsePayloadCues(raw: unknown): YtCachedCue[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_CUES) {
    return null;
  }
  const out: YtCachedCue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const startMs = Number(row.startMs);
    const endMs = Number(row.endMs);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
    if (typeof row.main !== "string") return null;
    if (typeof row.secondary !== "string") return null;
    out.push({
      startMs,
      endMs,
      main: row.main,
      secondary: row.secondary,
    });
  }
  return out;
}

async function requireUser(request: Request) {
  let auth: Awaited<ReturnType<typeof resolveRequestAuth>> | null = null;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
  }
  if (!auth) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Authentication is not configured." },
        { status: 503, headers: getCorsHeaders(request) },
      ),
    };
  }
  if (!auth.user) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Please sign in to use translation." },
        { status: 401, headers: getCorsHeaders(request) },
      ),
    };
  }
  return { user: auth.user };
}

function baseKeyFromBody(
  body: Record<string, unknown>,
  modes: NonNullable<ReturnType<typeof parseModes>>,
  sourceCuesHash: string,
): YtCueSetLookupKey | null {
  const videoId =
    typeof body.videoId === "string" ? body.videoId.trim() : "";
  const sourceTrackKey =
    typeof body.sourceTrackKey === "string"
      ? body.sourceTrackKey.trim()
      : "";
  const sourceTrackLang =
    typeof body.sourceTrackLang === "string"
      ? body.sourceTrackLang.trim()
      : "";
  if (!videoId || !sourceTrackKey || sourceTrackLang.length < 2) return null;
  return normalizeYtCueSetKey({
    videoId,
    sourceTrackKey,
    sourceTrackLang,
    mainMode: modes.mainMode,
    mainLang: modes.mainLang,
    secondaryMode: modes.secondaryMode,
    secondaryLang: modes.secondaryLang,
    sourceCuesHash,
  });
}

async function handlePost(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { ok: false, error: "Invalid body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const record = body as Record<string, unknown>;
  const op = record.op === "upsert" ? "upsert" : "lookup";

  const auth = await requireUser(request);
  if ("error" in auth) return auth.error;

  const modes = parseModes(record);
  if (!modes) {
    return NextResponse.json(
      { ok: false, error: "Invalid main/secondary mode or language." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const admin = getAdminClient();
  if (!admin) {
    logYoutubeCueSetCacheUnavailable("no admin client");
    return NextResponse.json(
      { ok: false, error: "Cache unavailable.", hit: false },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  if (op === "lookup") {
    const sourceCues = parseSourceCues(record.sourceCues);
    if (!sourceCues) {
      return NextResponse.json(
        { ok: false, error: "sourceCues array is required." },
        { status: 400, headers: getCorsHeaders(request) },
      );
    }
    const sourceCuesHash = youtubeSourceCuesHash(sourceCues);
    const key = baseKeyFromBody(record, modes, sourceCuesHash);
    if (!key) {
      return NextResponse.json(
        { ok: false, error: "videoId / track fields required." },
        { status: 400, headers: getCorsHeaders(request) },
      );
    }

    try {
      const payload = await lookupYoutubeCueSet(admin, key);
      if (payload) {
        logYoutubeCueSetCache({
          hit: true,
          videoId: key.videoId,
          sourceTrackKey: key.sourceTrackKey,
          mainMode: key.mainMode,
          mainLang: key.mainLang,
          secondaryMode: key.secondaryMode,
          secondaryLang: key.secondaryLang,
          cues: payload.cues.length,
        });
        return NextResponse.json(
          {
            ok: true,
            hit: true,
            sourceCuesHash,
            cues: payload.cues,
          },
          { headers: getCorsHeaders(request) },
        );
      }
      logYoutubeCueSetCache({
        hit: false,
        videoId: key.videoId,
        sourceTrackKey: key.sourceTrackKey,
        mainMode: key.mainMode,
        mainLang: key.mainLang,
        secondaryMode: key.secondaryMode,
        secondaryLang: key.secondaryLang,
      });
      return NextResponse.json(
        { ok: true, hit: false, sourceCuesHash },
        { headers: getCorsHeaders(request) },
      );
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      logYoutubeCueSetCacheUnavailable(reason);
      return NextResponse.json(
        {
          ok: true,
          hit: false,
          sourceCuesHash,
          cacheUnavailable: true,
          error: reason,
        },
        { headers: getCorsHeaders(request) },
      );
    }
  }

  // upsert
  const sourceCuesHashRaw =
    typeof record.sourceCuesHash === "string"
      ? record.sourceCuesHash.trim().toLowerCase()
      : "";
  const sourceCues = parseSourceCues(record.sourceCues);
  const sourceCuesHash =
    sourceCuesHashRaw.length === 64
      ? sourceCuesHashRaw
      : sourceCues
        ? youtubeSourceCuesHash(sourceCues)
        : "";
  if (sourceCuesHash.length !== 64) {
    return NextResponse.json(
      { ok: false, error: "sourceCuesHash or sourceCues required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const cues = parsePayloadCues(record.cues);
  if (!cues) {
    return NextResponse.json(
      { ok: false, error: "cues payload is required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const key = baseKeyFromBody(record, modes, sourceCuesHash);
  if (!key) {
    return NextResponse.json(
      { ok: false, error: "videoId / track fields required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  try {
    await upsertYoutubeCueSet(admin, key, { cues });
    logYoutubeCueSetCache({
      hit: false,
      videoId: key.videoId,
      sourceTrackKey: key.sourceTrackKey,
      mainMode: key.mainMode,
      mainLang: key.mainLang,
      secondaryMode: key.secondaryMode,
      secondaryLang: key.secondaryLang,
      cues: cues.length,
      reason: "upsert",
    });
    return NextResponse.json(
      { ok: true, saved: true, sourceCuesHash },
      { headers: getCorsHeaders(request) },
    );
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    logYoutubeCueSetCacheUnavailable(reason);
    return NextResponse.json(
      { ok: false, error: reason },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }
}

export const OPTIONS = withApiAccessLog(
  "/api/translate-youtube-subs",
  handleOptions,
);
export const POST = withApiAccessLog(
  "/api/translate-youtube-subs",
  handlePost,
);
