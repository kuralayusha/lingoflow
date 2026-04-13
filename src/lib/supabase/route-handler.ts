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
    { ok: false, error: "Geçersiz JSON gövdesi." },
    { status: 400 },
  );
}

export function supabaseEnvMissingResponse() {
  return NextResponse.json(
    {
      ok: false,
      error:
        "Sunucu yapılandırması eksik. NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY gerekli.",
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
