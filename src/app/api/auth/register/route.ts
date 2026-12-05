import { withApiAccessLog } from "@/lib/api-access-log";
import { mapAuthError } from "@/lib/auth-errors";
import { getAppUrl } from "@/lib/app-url";
import {
  defaultNameFromEmail,
  ensureTranslateProfileForUser,
} from "@/lib/settings-service";
import { createServerClient } from "@/lib/supabase/server";
import {
  isSupabaseEnvError,
  jsonInvalidBody,
  parseJsonBody,
  supabaseEnvMissingResponse,
} from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

const NAME_MAX = 80;
/** @see src/components/auth/password-strength.ts */
const PASSWORD_MIN_LENGTH = 6;

function readString(
  body: unknown,
  key: string,
): string | null {
  if (typeof body !== "object" || body === null) return null;
  const v = (body as Record<string, unknown>)[key];
  return typeof v === "string" ? v : null;
}

async function handleRegister(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return jsonInvalidBody();

  const body = parsed.body;
  const emailRaw = readString(body, "email");
  const password = readString(body, "password");
  const nameRaw = readString(body, "name");
  const email = emailRaw?.trim() ?? "";
  const nameInput = (nameRaw ?? "").trim().slice(0, NAME_MAX);
  const name = nameInput || defaultNameFromEmail(email);

  if (!email || !password) {
    return NextResponse.json(
      { ok: false, error: "Email and password are required." },
      { status: 400 },
    );
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return NextResponse.json(
      {
        ok: false,
        error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
      },
      { status: 400 },
    );
  }

  try {
    const supabase = await createServerClient();
    const appUrl = getAppUrl();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: appUrl
          ? `${appUrl}/auth/callback?next=/dashboard`
          : undefined,
        data: {
          name,
        },
      },
    });

    if (error) {
      return NextResponse.json(
        { ok: false, error: mapAuthError(error.message) },
        { status: 400 },
      );
    }

    const hasSession = Boolean(data.session);
    if (hasSession && data.user) {
      await ensureTranslateProfileForUser(supabase, data.user);
    }

    return NextResponse.json({
      ok: true,
      session: hasSession,
      message: hasSession
        ? undefined
        : "Registration received. If email verification is on, check your inbox.",
    });
  } catch (e) {
    if (isSupabaseEnvError(e)) return supabaseEnvMissingResponse();
    return NextResponse.json(
      { ok: false, error: "Could not complete registration. Please try again." },
      { status: 500 },
    );
  }
}

export const POST = withApiAccessLog("/api/auth/register", handleRegister);
