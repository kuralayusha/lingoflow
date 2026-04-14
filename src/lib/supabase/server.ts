import { createServerClient as createSbServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

type RequestAuthSource = "bearer" | "cookie" | null;

function getSupabaseUrlAndKey(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url?.trim() || !key?.trim()) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY gerekli.",
    );
  }

  return {
    url: url.trim(),
    key: key.trim(),
  };
}

function readBearerAccessToken(request: Request): string | null {
  const authorization = request.headers.get("authorization")?.trim();
  if (!authorization) return null;

  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token ? token : null;
}

function createBearerClient(accessToken: string): SupabaseClient {
  const { url, key } = getSupabaseUrlAndKey();

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function createServerClient(): Promise<SupabaseClient> {
  const { url, key } = getSupabaseUrlAndKey();

  const cookieStore = await cookies();

  return createSbServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Component — set edilemeyebilir; middleware oturumu yeniler.
        }
      },
    },
  });
}

export async function resolveRequestAuth(
  request: Request,
): Promise<{
  supabase: SupabaseClient;
  user: User | null;
  authSource: RequestAuthSource;
}> {
  const bearerToken = readBearerAccessToken(request);

  if (bearerToken) {
    const bearerSupabase = createBearerClient(bearerToken);
    const {
      data: { user },
    } = await bearerSupabase.auth.getUser(bearerToken);

    if (user) {
      return {
        supabase: bearerSupabase,
        user,
        authSource: "bearer",
      };
    }
  }

  const cookieSupabase = await createServerClient();
  const {
    data: { user },
  } = await cookieSupabase.auth.getUser();

  return {
    supabase: cookieSupabase,
    user,
    authSource: user ? "cookie" : null,
  };
}
