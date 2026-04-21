import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import {
  isSupabaseEnvError,
  jsonInvalidBody,
  parseJsonBody,
  supabaseEnvMissingResponse,
} from "@/lib/supabase/route-handler";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

function getSupabaseUrlAndKey(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url?.trim() || !key?.trim()) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY gerekli.",
    );
  }
  return { url: url.trim(), key: key.trim() };
}

async function handleMobileRefreshOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleMobileRefresh(request: Request) {
  const cors = getCorsHeaders(request);

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    const r = jsonInvalidBody();
    return NextResponse.json(await r.json(), { status: r.status, headers: cors });
  }

  const body = parsed.body;
  const refreshToken =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { refreshToken?: unknown }).refreshToken === "string"
      ? (body as { refreshToken: string }).refreshToken.trim()
      : "";

  if (!refreshToken) {
    return NextResponse.json(
      { ok: false, error: "refreshToken gerekli." },
      { status: 400, headers: cors },
    );
  }

  try {
    const { url, key } = getSupabaseUrlAndKey();
    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session || !data.user) {
      return NextResponse.json(
        { ok: false, error: "Oturum yenilenemedi. Lütfen tekrar giriş yapın." },
        { status: 401, headers: cors },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
        tokenType: data.session.token_type,
        user: {
          id: data.user.id,
          email: data.user.email ?? "",
        },
      },
      { headers: cors },
    );
  } catch (e) {
    if (isSupabaseEnvError(e)) {
      const r = supabaseEnvMissingResponse();
      return NextResponse.json(await r.json(), { status: r.status, headers: cors });
    }
    return NextResponse.json(
      { ok: false, error: "Oturum yenilenemedi." },
      { status: 500, headers: cors },
    );
  }
}

export const OPTIONS = withApiAccessLog(
  "/api/auth/mobile-refresh",
  handleMobileRefreshOptions,
);
export const POST = withApiAccessLog(
  "/api/auth/mobile-refresh",
  handleMobileRefresh,
);
