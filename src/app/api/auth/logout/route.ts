import { withApiAccessLog } from "@/lib/api-access-log";
import { createServerClient } from "@/lib/supabase/server";
import {
  isSupabaseEnvError,
  supabaseEnvMissingResponse,
} from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

async function handleLogout(request: Request) {
  void request;
  try {
    const supabase = await createServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (isSupabaseEnvError(e)) return supabaseEnvMissingResponse();
    return NextResponse.json(
      { ok: false, error: "Could not sign out." },
      { status: 500 },
    );
  }
}

export const POST = withApiAccessLog("/api/auth/logout", handleLogout);
