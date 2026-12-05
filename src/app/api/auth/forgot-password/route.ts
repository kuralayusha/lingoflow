import { withApiAccessLog } from "@/lib/api-access-log";
import { mapAuthError } from "@/lib/auth-errors";
import { getAppUrl } from "@/lib/app-url";
import { createServerClient } from "@/lib/supabase/server";
import {
  isSupabaseEnvError,
  jsonInvalidBody,
  parseJsonBody,
  supabaseEnvMissingResponse,
} from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

async function handleForgotPassword(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return jsonInvalidBody();

  const body = parsed.body;
  const email =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { email?: unknown }).email === "string"
      ? (body as { email: string }).email.trim()
      : "";

  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Email address is required." },
      { status: 400 },
    );
  }

  try {
    const supabase = await createServerClient();
    const appUrl = getAppUrl();
    const redirectTo = appUrl ? `${appUrl}/update-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      redirectTo ? { redirectTo } : undefined,
    );
    if (error) {
      return NextResponse.json(
        { ok: false, error: mapAuthError(error.message) },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (isSupabaseEnvError(e)) return supabaseEnvMissingResponse();
    return NextResponse.json(
      { ok: false, error: "The request could not be sent. Please try again." },
      { status: 500 },
    );
  }
}

export const POST = withApiAccessLog(
  "/api/auth/forgot-password",
  handleForgotPassword,
);
