import { getCorsHeaders } from "@/lib/cors";
import { meaningJsonToLearnerAnalysis } from "@/lib/library-api";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import {
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsRow,
} from "@/lib/settings-service";
import { getAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import type {
  CommunityFeaturedLeader,
  CommunityTrendingWord,
  CommunityWordOfDay,
  LangMixEntry,
} from "@/lib/community-types";
import { ensureUserTracksWordAnalysis } from "@/lib/user-tracked-words";
import { normalizeSourceLangCode } from "@/lib/word-analysis-store";
import { NextResponse } from "next/server";

export type {
  CommunityFeaturedLeader,
  CommunityTrendingWord,
  CommunityWordOfDay,
  LangMixEntry,
} from "@/lib/community-types";

function parseLangMix(raw: unknown): LangMixEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: LangMixEntry[] = [];
  for (const x of raw) {
    if (typeof x !== "object" || x === null) continue;
    const o = x as Record<string, unknown>;
    const lang = typeof o.lang === "string" ? o.lang : "";
    const percent =
      typeof o.percent === "number" ? o.percent : Number(o.percent);
    if (!lang || !Number.isFinite(percent)) continue;
    out.push({ lang: normalizeSourceLangCode(lang), percent });
  }
  return out;
}

function pickWeightedSourceLang(mix: LangMixEntry[]): string {
  if (mix.length === 0) return "en";
  const sorted = [...mix].sort((a, b) => b.percent - a.percent);
  const dominant = sorted[0]!.lang;
  const rare = sorted[sorted.length - 1]!.lang;
  if (sorted.length === 1) return dominant;
  return Math.random() < 0.72 ? dominant : rare;
}

function buildWordPayload(
  row: {
    id: string;
    term: string;
    meaning_json: unknown;
    source_lang: string;
    target_lang: string;
  },
  source: "global" | "library",
  canAdd: boolean,
  tracking: {
    isTracking: boolean;
    trackedEntryId: string | null;
    trackStatus: "learning" | "mastered" | null;
  },
): CommunityWordOfDay {
  const parsed = meaningJsonToLearnerAnalysis(row.meaning_json);
  const meaning = parsed?.analysis?.meaning?.trim() ?? "";
  const snippet =
    meaning.length > 220 ? `${meaning.slice(0, 217).trim()}…` : meaning;
  return {
    source,
    wordAnalysisId: row.id,
    term: row.term || "",
    ipa: (parsed?.sourcePronunciation ?? "").trim(),
    gloss: (parsed?.translation ?? "").trim(),
    meaningSnippet: snippet,
    sourceLang: normalizeSourceLangCode(String(row.source_lang ?? "")),
    targetLang: normalizeSourceLangCode(String(row.target_lang ?? "")),
    canAdd,
    ...tracking,
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

export async function GET(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  log.info("community_get_start", { path: "/api/community" });

  let supabase: Awaited<ReturnType<typeof createServerClient>> | null = null;
  try {
    supabase = await createServerClient();
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const admin = getAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server configuration is incomplete." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const { data: leadersRaw, error: leadersErr } = await supabase.rpc(
    "get_community_featured_leaders",
    { p_limit: 4 },
  );

  if (leadersErr) {
    log.error("community_featured_leaders_fail", leadersErr);
    return NextResponse.json(
      { ok: false, error: "Could not load community data." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const featured: CommunityFeaturedLeader[] = (leadersRaw ?? []).map(
    (r: { user_id: string; display_name: string; rank_point: number }) => ({
      userId: r.user_id,
      displayName: String(r.display_name ?? "").trim() || "—",
      rankPoint: Number(r.rank_point ?? 0),
    }),
  );

  const { data: trendRaw, error: trendErr } = await admin
    .from("translate_word_analyses")
    .select("id, term, view_count, meaning_json")
    .eq("version", 0)
    .order("view_count", { ascending: false })
    .limit(200);

  if (trendErr) {
    log.warn("community_trending_read_warn", { message: trendErr.message });
  }

  const trending: CommunityTrendingWord[] = [];
  for (const row of trendRaw ?? []) {
    const mj = row.meaning_json as { inputType?: string; isPrivate?: boolean } | null;
    if (mj?.isPrivate === true) continue;
    if (mj?.inputType !== "word") continue;
    const term = String(row.term ?? "").trim();
    if (!term) continue;
    trending.push({
      rank: trending.length + 1,
      wordAnalysisId: String(row.id),
      term,
      viewCount: Number(row.view_count ?? 0),
    });
    if (trending.length >= 50) break;
  }

  const profile = await fetchTranslateProfileRow(supabase, user.id);
  const stats = await fetchTranslateProfileStatsRow(supabase, user.id);
  const targetPref = normalizeSourceLangCode(
    profile.data?.preferred_language ?? "en",
  );

  const { data: trackedRows } = await admin
    .from("translate_user_tracked_words")
    .select("word_analysis_id")
    .eq("user_id", user.id);

  const trackedIds = [
    ...new Set((trackedRows ?? []).map((t) => t.word_analysis_id as string)),
  ];
  const excludeIds = trackedIds;

  const mix = parseLangMix(stats.data?.source_lang_mix);
  const weightedSl = pickWeightedSourceLang(mix);

  type WRow = {
    id: string;
    term: string;
    meaning_json: unknown;
    source_lang: string;
    target_lang: string;
  };

  let wordRow: WRow | null = null;
  let wordSource: "global" | "library" = "global";
  let canAdd = false;

  const tryGlobal = async (sl: string) => {
    const { data, error } = await admin.rpc("pick_community_word_candidate", {
      p_target_lang: targetPref,
      p_source_lang: sl,
      p_exclude_ids: excludeIds,
    });
    if (error || !data?.length) return null;
    const row = data[0] as WRow;
    return row;
  };

  const tryGlobalAnySource = async () => {
    const { data, error } = await admin.rpc("pick_community_word_any_source", {
      p_target_lang: targetPref,
      p_exclude_ids: excludeIds,
    });
    if (error || !data?.length) return null;
    return data[0] as WRow;
  };

  wordRow = await tryGlobal(weightedSl);
  if (!wordRow && mix.length > 0) {
    const order = [...mix].sort((a, b) => b.percent - a.percent);
    for (const e of order) {
      if (e.lang === weightedSl) continue;
      wordRow = await tryGlobal(e.lang);
      if (wordRow) break;
    }
  }
  if (!wordRow) {
    wordRow = await tryGlobalAnySource();
  }
  if (wordRow) {
    canAdd = true;
  } else {
    const { data: libData, error: libErr } = await admin.rpc(
      "pick_community_word_from_library",
      { p_user_id: user.id },
    );
    if (!libErr && libData?.length) {
      wordRow = libData[0] as WRow;
      wordSource = "library";
      canAdd = false;
    }
  }

  let wordTracking: {
    isTracking: boolean;
    trackedEntryId: string | null;
    trackStatus: "learning" | "mastered" | null;
  } = {
    isTracking: false,
    trackedEntryId: null,
    trackStatus: null,
  };
  if (wordRow) {
    const { data: trRow } = await admin
      .from("translate_user_tracked_words")
      .select("id, status")
      .eq("user_id", user.id)
      .eq("word_analysis_id", wordRow.id)
      .maybeSingle();
    if (trRow?.id) {
      const st = trRow.status === "mastered" ? "mastered" : "learning";
      wordTracking = {
        isTracking: true,
        trackedEntryId: String(trRow.id),
        trackStatus: st,
      };
    }
  }

  const wordOfDay: CommunityWordOfDay | null = wordRow
    ? buildWordPayload(wordRow, wordSource, canAdd, wordTracking)
    : null;

  return NextResponse.json(
    {
      ok: true,
      data: {
        featured,
        trending,
        wordOfDay,
        sourceLangMix: mix,
        targetLangMix: parseLangMix(stats.data?.target_lang_mix),
      },
    },
    { headers: getCorsHeaders(request) },
  );
}

export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);

  let supabase: Awaited<ReturnType<typeof createServerClient>> | null = null;
  try {
    supabase = await createServerClient();
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const admin = getAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Server configuration is incomplete." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const wordAnalysisId =
    typeof body === "object" &&
    body !== null &&
    "wordAnalysisId" in body &&
    typeof (body as { wordAnalysisId: unknown }).wordAnalysisId === "string"
      ? (body as { wordAnalysisId: string }).wordAnalysisId.trim()
      : null;

  if (!wordAnalysisId) {
    return NextResponse.json(
      { ok: false, error: "wordAnalysisId is required." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const { data: wa, error: waErr } = await admin
    .from("translate_word_analyses")
    .select("id, source_lang, meaning_json")
    .eq("id", wordAnalysisId)
    .eq("version", 0)
    .maybeSingle();

  if (waErr || !wa?.id) {
    return NextResponse.json(
      { ok: false, error: "Word not found (v0 analysis required)." },
      { status: 404, headers: getCorsHeaders(request) },
    );
  }

  const mj = wa.meaning_json as { inputType?: string } | null;
  if (mj?.inputType !== "word") {
    return NextResponse.json(
      { ok: false, error: "Only word analyses can be added." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const r = await ensureUserTracksWordAnalysis(
    admin,
    user.id,
    wordAnalysisId,
    String(wa.source_lang ?? "en"),
  );

  if (!r.ok) {
    log.warn("community_track_word_fail", { message: r.message });
    return NextResponse.json(
      { ok: false, error: r.message },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const { data: tracked } = await admin
    .from("translate_user_tracked_words")
    .select("id, status")
    .eq("user_id", user.id)
    .eq("word_analysis_id", wordAnalysisId)
    .maybeSingle();

  const trackStatus: "learning" | "mastered" =
    tracked?.status === "mastered" ? "mastered" : "learning";

  return NextResponse.json(
    {
      ok: true,
      data: {
        trackedEntryId: tracked?.id ? String(tracked.id) : null,
        trackStatus,
      },
    },
    { headers: getCorsHeaders(request) },
  );
}
