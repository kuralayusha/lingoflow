import { withApiAccessLog } from "@/lib/api-access-log";
import { mapAuthError } from "@/lib/auth-errors";
import { getCorsHeaders } from "@/lib/cors";
import { ensureTranslateProfileForUser } from "@/lib/settings-service";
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

async function handleMobileLoginOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function handleMobileLogin(request: Request) {
  const cors = getCorsHeaders(request);

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    const r = jsonInvalidBody();
    return NextResponse.json(await r.json(), { status: r.status, headers: cors });
  }

  const body = parsed.body;
  const email =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { email?: unknown }).email === "string"
      ? (body as { email: string }).email.trim()
      : "";
  const password =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { password?: unknown }).password === "string"
      ? (body as { password: string }).password
      : "";

  if (!email || !password) {
    return NextResponse.json(
      { ok: false, error: "E-posta ve parola gerekli." },
      { status: 400, headers: cors },
    );
  }

  try {
    const { url, key } = getSupabaseUrlAndKey();
    // Mobil için cookie yok; sadece JSON token döner.
    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      return NextResponse.json(
        { ok: false, error: mapAuthError(error?.message ?? "Giriş yapılamadı.") },
        { status: 401, headers: cors },
      );
    }

    // Profil satırı garantisi (ilk giriş / eski hesap için).
    try {
      await ensureTranslateProfileForUser(supabase, data.user);
    } catch {
      // Profil oluşturulamadıysa bile login başarısını bozma; istemci /api/settings çağırır.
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
      { ok: false, error: "Giriş yapılamadı. Lütfen tekrar deneyin." },
      { status: 500, headers: cors },
    );
  }
}

export const OPTIONS = withApiAccessLog(
  "/api/auth/mobile-login",
  handleMobileLoginOptions,
);
export const POST = withApiAccessLog("/api/auth/mobile-login", handleMobileLogin);
