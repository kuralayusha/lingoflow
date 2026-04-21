import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { meaningJsonToLearnerAnalysis } from "@/lib/library-api";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

async function handleLibraryEntryOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleLibraryEntryGet(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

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

  const { data: row, error } = await supabase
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
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    // log.error("library_entry_get_fail", error);
    return NextResponse.json(
      { ok: false, error: "Could not load entry." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  if (!row) {
    return NextResponse.json(
      { ok: false, error: "Not found." },
      { status: 404, headers: getCorsHeaders(request) },
    );
  }

  const rel = row.translate_word_analyses as
    | { term?: string; meaning_json?: unknown }
    | { term?: string; meaning_json?: unknown }[]
    | null;
  const w = Array.isArray(rel) ? rel[0] : rel;
  const analysis = meaningJsonToLearnerAnalysis(w?.meaning_json);
  if (!analysis) {
    return NextResponse.json(
      { ok: false, error: "Stored analysis is invalid or outdated." },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }

  const st = row.status === "mastered" ? "mastered" : "learning";

  // log.info("library_entry_get_ok", { id });

  return NextResponse.json(
    {
      ok: true,
      data: {
        tracked: {
          id: String(row.id),
          wordAnalysisId: String(row.word_analysis_id),
          masteryScore: Number(row.mastery_score ?? 0),
          lastReviewedAt:
            row.last_reviewed_at === null || row.last_reviewed_at === undefined
              ? null
              : String(row.last_reviewed_at),
          status: st,
          createdAt: String(row.created_at),
          sourceLang: typeof row.source_lang === "string" ? row.source_lang : "",
        },
        analysis,
      },
    },
    { headers: getCorsHeaders(request) },
  );
}

async function handleLibraryEntryDelete(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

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

  const { data: deletedRows, error } = await supabase
    .from("translate_user_tracked_words")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    // log.error("library_entry_delete_fail", error);
    return NextResponse.json(
      { ok: false, error: "Could not remove entry." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  if (!deletedRows?.length) {
    return NextResponse.json(
      { ok: false, error: "Not found." },
      { status: 404, headers: getCorsHeaders(request) },
    );
  }

  // log.info("library_entry_delete_ok", { id });
  return NextResponse.json({ ok: true }, { headers: getCorsHeaders(request) });
}

export const OPTIONS = withApiAccessLog(
  "/api/library/entries/[id]",
  handleLibraryEntryOptions,
);
export const GET = withApiAccessLog(
  "/api/library/entries/[id]",
  handleLibraryEntryGet,
);
export const DELETE = withApiAccessLog(
  "/api/library/entries/[id]",
  handleLibraryEntryDelete,
);
