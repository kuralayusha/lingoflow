import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import {
  glossPreviewFromAiPayload,
  truncatePreview,
  type TranslateHistoryKind,
  type TranslateHistoryListItem,
} from "@/lib/translate-history-api";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { normalizeSourceLangCode } from "@/lib/word-analysis-store";
import { NextResponse } from "next/server";

const PER_TABLE = 20;
const FINAL_LIMIT = 20;
const TERM_MAX = 140;

type Row = {
  id: string;
  original_text: string;
  source_lang: string;
  target_lang: string;
  created_at: string;
  ai_payload: unknown;
};

function mapRow(kind: TranslateHistoryKind, r: Row): TranslateHistoryListItem {
  const term = truncatePreview(r.original_text, TERM_MAX);
  const gloss = glossPreviewFromAiPayload(kind, r.ai_payload);
  return {
    kind,
    id: String(r.id),
    term,
    gloss: gloss || "—",
    sourceLang: normalizeSourceLangCode(String(r.source_lang ?? "")),
    targetLang: normalizeSourceLangCode(String(r.target_lang ?? "")),
    createdAt: String(r.created_at ?? ""),
  };
}

async function handleTranslateHistoryOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleTranslateHistoryGet(request: Request) {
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

  const uid = user.id;

  const [pRes, sRes, phRes, wRes] = await Promise.all([
    supabase
      .from("translate_paragraph_analyses")
      .select("id, original_text, source_lang, target_lang, created_at, ai_payload")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(PER_TABLE),
    supabase
      .from("translate_sentence_analyses")
      .select("id, original_text, source_lang, target_lang, created_at, ai_payload")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(PER_TABLE),
    supabase
      .from("translate_phrase_analyses")
      .select("id, original_text, source_lang, target_lang, created_at, ai_payload")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(PER_TABLE),
    supabase
      .from("translate_dictionary_entries")
      .select("id, original_text, source_lang, target_lang, created_at, ai_payload")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(PER_TABLE),
  ]);

  const errs = [pRes.error, sRes.error, phRes.error, wRes.error].filter(Boolean);
  if (errs.length > 0) {
    // log.error("translate_history_list_fail", errs[0]);
    return NextResponse.json(
      { ok: false, error: "Could not load history." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const merged: TranslateHistoryListItem[] = [
    ...((pRes.data ?? []) as Row[]).map((r) => mapRow("paragraph", r)),
    ...((sRes.data ?? []) as Row[]).map((r) => mapRow("sentence", r)),
    ...((phRes.data ?? []) as Row[]).map((r) => mapRow("phrase", r)),
    ...((wRes.data ?? []) as Row[]).map((r) => mapRow("word", r)),
  ];

  merged.sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });

  const items = merged.slice(0, FINAL_LIMIT);

  // log.info("translate_history_list_ok", { count: items.length });

  return NextResponse.json(
    { ok: true, data: { items } },
    { headers: getCorsHeaders(request) },
  );
}

export const OPTIONS = withApiAccessLog(
  "/api/translate/history",
  handleTranslateHistoryOptions,
);
export const GET = withApiAccessLog(
  "/api/translate/history",
  handleTranslateHistoryGet,
);
