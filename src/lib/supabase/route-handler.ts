import { NextResponse } from "next/server";

export async function parseJsonBody(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false }> {
  try {
    const body = await request.json();
    return { ok: true, body };
  } catch {
    return { ok: false };
  }
}

export function jsonInvalidBody() {
  return NextResponse.json(
    { ok: false, error: "Invalid JSON body." },
    { status: 400 },
  );
}

export function supabaseEnvMissingResponse() {
  return NextResponse.json(
    {
      ok: false,
      error:
        "Server configuration is incomplete. NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required.",
    },
    { status: 503 },
  );
}

export function isSupabaseEnvError(e: unknown): boolean {
  return (
    e instanceof Error &&
    e.message.includes("NEXT_PUBLIC_SUPABASE_URL") &&
    e.message.includes("ANON_KEY")
  );
}
