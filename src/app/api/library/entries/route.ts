import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import {
  decodeLibraryOffsetCursor,
  encodeLibraryOffsetCursor,
  glossFromMeaningJson,
  parseLibraryListLimit,
  type LibraryEntryListItem,
  type LibraryListSort,
  type LibraryListStatus,
} from "@/lib/library-api";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { getAdminClient } from "@/lib/supabase/admin";
import { ensureUserTracksWordAnalysis } from "@/lib/user-tracked-words";
import { NextResponse } from "next/server";

async function handleLibraryEntriesOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

function languageLabelEn(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

async function handleLibraryEntriesGet(request: Request) {
  let auth: Awaited<ReturnType<typeof resolveRequestAuth>>;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const { supabase, user } = auth;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const url = new URL(request.url);
  const sourceLangRaw = (url.searchParams.get("sourceLang") ?? "all").trim().toLowerCase();
  const sourceLang = sourceLangRaw === "all" ? "all" : sourceLangRaw.slice(0, 8);
  const status = (url.searchParams.get("status") ?? "all") as LibraryListStatus;
  const sort = (url.searchParams.get("sort") ?? "newest") as LibraryListSort;
  const limit = parseLibraryListLimit(url.searchParams.get("limit"));
  const offset = decodeLibraryOffsetCursor(url.searchParams.get("cursor"));

  if (!["all", "learning", "mastered"].includes(status)) {
    return NextResponse.json(
      { ok: false, error: "Invalid status." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }
  if (!["newest", "oldest"].includes(sort)) {
    return NextResponse.json(
      { ok: false, error: "Invalid sort." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  let countQ = supabase
    .from("translate_user_tracked_words")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (sourceLang !== "all") {
    countQ = countQ.eq("source_lang", sourceLang);
  }
  if (status !== "all") {
    countQ = countQ.eq("status", status);
  }

  const { count: totalCount, error: countErr } = await countQ;
  if (countErr) {
    // log.error("library_entries_count_fail", countErr);
    return NextResponse.json(
      { ok: false, error: "Could not load library." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const ascending = sort === "oldest";
  let listQ = supabase
    .from("translate_user_tracked_words")
    .select(
      `
      id,
      word_analysis_id,
      mastery_score,
      last_reviewed_at,
      status,
      created_at,
      source_lang,
      translate_word_analyses!word_analysis_id ( term, meaning_json )
    `,
    )
    .eq("user_id", user.id);

  if (sourceLang !== "all") {
    listQ = listQ.eq("source_lang", sourceLang);
  }
  if (status !== "all") {
    listQ = listQ.eq("status", status);
  }

  listQ = listQ
    .order("created_at", { ascending })
    .order("id", { ascending })
    .range(offset, offset + limit - 1);

  const { data: rows, error: listErr } = await listQ;

  if (listErr) {
    // log.error("library_entries_list_fail", listErr);
    return NextResponse.json(
      { ok: false, error: "Could not load library." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const { data: langRows, error: langErr } = await supabase
    .from("translate_user_tracked_words")
    .select("source_lang")
    .eq("user_id", user.id);

  if (langErr) {
    // log.warn("library_entries_langs_fail", { message: langErr.message });
  }
  const langSet = new Set<string>();
  for (const r of langRows ?? []) {
    if (typeof r.source_lang === "string" && r.source_lang) {
      langSet.add(r.source_lang.toLowerCase().slice(0, 8));
    }
  }
  const availableSourceLangs = [...langSet].sort().map((code) => ({
    code,
    label: languageLabelEn(code),
  }));

  const items: LibraryEntryListItem[] = (rows ?? []).map((row) => {
    const rel = row.translate_word_analyses as
      | { term?: string; meaning_json?: unknown }
      | { term?: string; meaning_json?: unknown }[]
      | null;
    const w = Array.isArray(rel) ? rel[0] : rel;
    const term = typeof w?.term === "string" ? w.term : "";
    const gloss = glossFromMeaningJson(w?.meaning_json);
    const st = row.status === "mastered" ? "mastered" : "learning";
    return {
      id: String(row.id),
      wordAnalysisId: String(row.word_analysis_id),
      term,
      gloss,
      masteryScore: Number(row.mastery_score ?? 0),
      lastReviewedAt:
        row.last_reviewed_at === null || row.last_reviewed_at === undefined
          ? null
          : String(row.last_reviewed_at),
      status: st,
      createdAt: String(row.created_at),
      sourceLang: typeof row.source_lang === "string" ? row.source_lang : "",
    };
  });

  const hasMore = offset + items.length < (totalCount ?? 0);
  const nextCursor = hasMore ? encodeLibraryOffsetCursor(offset + limit) : null;

  // log.info("library_entries_get_ok", {
  //   n: items.length,
  //   offset,
  //   totalCount,
  // });

  return NextResponse.json(
    {
      ok: true,
      data: {
        items,
        totalCount: totalCount ?? 0,
        hasMore,
        nextCursor,
        availableSourceLangs,
      },
    },
    { headers: getCorsHeaders(request) },
  );
}

async function handleLibraryEntriesPost(request: Request) {
  let auth: Awaited<ReturnType<typeof resolveRequestAuth>>;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (!isSupabaseEnvError(e)) throw e;
    return NextResponse.json(
      { ok: false, error: "Authentication is not configured." },
      { status: 503, headers: getCorsHeaders(request) },
    );
  }

  const { user } = auth;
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

export const OPTIONS = withApiAccessLog(
  "/api/library/entries",
  handleLibraryEntriesOptions,
);
export const GET = withApiAccessLog(
  "/api/library/entries",
  handleLibraryEntriesGet,
);
export const POST = withApiAccessLog(
  "/api/library/entries",
  handleLibraryEntriesPost,
);
