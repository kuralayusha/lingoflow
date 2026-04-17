import { getCorsHeaders } from "@/lib/cors";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import { createServerClient } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

type BatchAction = "mastered" | "learning" | "untrack";

export async function PATCH(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { ok: false, error: "Invalid body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const o = body as Record<string, unknown>;
  const idsRaw = o.ids;
  const action = o.action as unknown;
  if (!Array.isArray(idsRaw) || idsRaw.length === 0) {
    return NextResponse.json(
      { ok: false, error: "ids must be a non-empty array." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (idsRaw.length > 200) {
    return NextResponse.json(
      { ok: false, error: "Too many ids." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const ids = idsRaw.filter((x): x is string => typeof x === "string" && x.length > 0);
  if (ids.length === 0) {
    return NextResponse.json(
      { ok: false, error: "ids must contain valid strings." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (action !== "mastered" && action !== "learning" && action !== "untrack") {
    return NextResponse.json(
      { ok: false, error: "action must be mastered, learning, or untrack." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (action === "untrack") {
    const { data, error } = await supabase
      .from("translate_user_tracked_words")
      .delete()
      .eq("user_id", user.id)
      .in("id", ids)
      .select("id");

    if (error) {
      log.error("library_batch_delete_fail", error);
      return NextResponse.json(
        { ok: false, error: "Could not remove entries." },
        { status: 500, headers: getCorsHeaders(request) },
      );
    }

    const deleted = data?.length ?? 0;
    log.info("library_batch_untrack_ok", { deleted });

    return NextResponse.json(
      { ok: true, data: { deleted } },
      { headers: getCorsHeaders(request) },
    );
  }

  const patch =
    action === "mastered"
      ? { status: "mastered" as const, mastery_score: 100 }
      : { status: "learning" as const, mastery_score: 0 };

  const { data, error } = await supabase
    .from("translate_user_tracked_words")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .in("id", ids)
    .select("id");

  if (error) {
    log.error("library_batch_patch_fail", error);
    return NextResponse.json(
      { ok: false, error: "Could not update entries." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const updated = data?.length ?? 0;
  log.info("library_batch_patch_ok", { action: action as BatchAction, updated });

  return NextResponse.json(
    { ok: true, data: { updated } },
    { headers: getCorsHeaders(request) },
  );
}
