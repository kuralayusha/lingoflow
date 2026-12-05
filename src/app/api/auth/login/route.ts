import { withApiAccessLog } from "@/lib/api-access-log";
import { mapAuthError } from "@/lib/auth-errors";
import { ensureTranslateProfileForUser } from "@/lib/settings-service";
import { createServerClient } from "@/lib/supabase/server";
import {
  isSupabaseEnvError,
  jsonInvalidBody,
  parseJsonBody,
  supabaseEnvMissingResponse,
} from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

async function handleLogin(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return jsonInvalidBody();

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
      { ok: false, error: "Email and password are required." },
      { status: 400 },
    );
  }

  try {
    const supabase = await createServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      return NextResponse.json(
        { ok: false, error: mapAuthError(error.message) },
        { status: 401 },
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await ensureTranslateProfileForUser(supabase, user);
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (isSupabaseEnvError(e)) return supabaseEnvMissingResponse();
    return NextResponse.json(
      { ok: false, error: "Could not sign in. Please try again." },
      { status: 500 },
    );
  }
}

export const POST = withApiAccessLog("/api/auth/login", handleLogin);
