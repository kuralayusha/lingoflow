import { getCorsHeaders } from "@/lib/cors";
import { DEFAULT_EXTENSION_UI } from "@/lib/extension-ui";
import { getExtensionUiStrings } from "@/lib/extension-ui-service";
import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import { isAllowedLanguage } from "@/lib/languages";
import {
  getTargetLanguage,
  setTargetLanguage,
  SupabaseNotConfiguredError,
} from "@/lib/settings-service";
import { NextResponse } from "next/server";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const started = performance.now();
  log.info("settings_get_start", { path: "/api/settings" });

  try {
    const targetLanguage = await getTargetLanguage();
    const resolved = targetLanguage ?? "en";

    let extensionUi = { ...DEFAULT_EXTENSION_UI };
    try {
      extensionUi = await getExtensionUiStrings(resolved);
    } catch (e) {
      log.warn("settings_extension_ui_fallback", {
        locale: resolved,
        message: e instanceof Error ? e.message : String(e),
      });
    }

    log.info("settings_get_ok", {
      targetLanguage: resolved,
      ms: Math.round(performance.now() - started),
    });
    return NextResponse.json(
      { ok: true, targetLanguage: resolved, extensionUi },
      { headers: getCorsHeaders(request) },
    );
  } catch (e) {
    log.error("settings_get_fail", e);
    const error = isMissingTableError(e)
      ? "The app_settings table is missing; run the SQL in supabase/migrations."
      : "Could not load settings.";
    return NextResponse.json(
      { ok: false, error },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }
}

function isMissingTableError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return (
    msg.includes("relation") && msg.includes("does not exist")
  ) || msg.includes("42P01");
}

export async function PATCH(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const started = performance.now();
  log.info("settings_patch_start", { path: "/api/settings" });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    log.warn("settings_patch_invalid_json");
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const raw =
    typeof body === "object" &&
    body !== null &&
    "targetLanguage" in body &&
    typeof (body as { targetLanguage: unknown }).targetLanguage === "string"
      ? (body as { targetLanguage: string }).targetLanguage
      : null;

  if (!raw || !isAllowedLanguage(raw)) {
    log.warn("settings_patch_invalid_language", {
      targetLanguagePreview: raw?.slice(0, 16),
    });
    return NextResponse.json(
      { ok: false, error: "Invalid language code." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  try {
    await setTargetLanguage(raw);
    log.info("settings_patch_ok", {
      targetLanguage: raw,
      ms: Math.round(performance.now() - started),
    });
    return NextResponse.json({ ok: true }, { headers: getCorsHeaders(request) });
  } catch (e) {
    if (e instanceof SupabaseNotConfiguredError) {
      log.warn("settings_patch_supabase_missing");
      return NextResponse.json(
        {
          ok: false,
          error:
            "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.",
        },
        { status: 503, headers: getCorsHeaders(request) },
      );
    }
    log.error("settings_patch_fail", e);
    const msg = isMissingTableError(e)
      ? "The app_settings table is missing; run the migration SQL in Supabase."
      : "Save failed.";
    return NextResponse.json(
      { ok: false, error: msg },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }
}
