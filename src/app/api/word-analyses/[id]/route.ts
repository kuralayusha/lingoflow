import { getCorsHeaders } from "@/lib/cors";
import { meaningJsonToLearnerAnalysis } from "@/lib/library-api";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import { createServerClient } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

/**
 * Paylaşımlı kelime analizi (translate_word_analyses v0) — kütüphane satırı olmadan okuma.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const { id } = await context.params;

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

  const { data: row, error } = await supabase
    .from("translate_word_analyses")
    .select("id, term, meaning_json")
    .eq("id", id)
    .eq("version", 0)
    .maybeSingle();

  if (error) {
    log.error("word_analysis_get_fail", error);
    return NextResponse.json(
      { ok: false, error: "Could not load analysis." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  if (!row) {
    return NextResponse.json(
      { ok: false, error: "Not found." },
      { status: 404, headers: getCorsHeaders(request) },
    );
  }

  const analysis = meaningJsonToLearnerAnalysis(row.meaning_json);
  if (!analysis) {
    return NextResponse.json(
      { ok: false, error: "Stored analysis is invalid or outdated." },
      { status: 502, headers: getCorsHeaders(request) },
    );
  }

  const { data: trackedRow } = await supabase
    .from("translate_user_tracked_words")
    .select("id, status")
    .eq("user_id", user.id)
    .eq("word_analysis_id", row.id)
    .maybeSingle();

  const isTracking = Boolean(trackedRow?.id);
  const trackedEntryId = trackedRow?.id ? String(trackedRow.id) : null;
  const trackStatus: "learning" | "mastered" | null = !trackedRow
    ? null
    : trackedRow.status === "mastered"
      ? "mastered"
      : "learning";

  const mj = row.meaning_json as { inputType?: string } | null;
  const canTrack = mj?.inputType === "word";

  log.info("word_analysis_get_ok", { id: row.id });

  return NextResponse.json(
    {
      ok: true,
      data: {
        wordAnalysisId: String(row.id),
        term: String(row.term ?? ""),
        analysis,
        canTrack,
        isTracking,
        trackedEntryId,
        trackStatus,
      },
    },
    { headers: getCorsHeaders(request) },
  );
}
