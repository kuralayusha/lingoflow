import { createServerClient } from "@/lib/supabase/server";
import {
  isSupabaseEnvError,
  supabaseEnvMissingResponse,
} from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

export async function POST() {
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
      { ok: false, error: "Çıkış yapılamadı." },
      { status: 500 },
    );
  }
}
