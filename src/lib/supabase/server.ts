import { createServerClient as createSbServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

type RequestAuthSource = "bearer" | "cookie" | null;
type RequestAuthScheme = "bearer" | "other" | null;

export type RequestAuthTransportDebug = {
  hasAuthorizationHeader: boolean;
  authorizationScheme: RequestAuthScheme;
  hasBearerToken: boolean;
  bearerTokenLength: number | null;
  bearerLooksLikeJwt: boolean;
  hasCookieHeader: boolean;
  cookieCount: number;
  supabaseCookieNames: string[];
};

function getSupabaseUrlAndKey(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url?.trim() || !key?.trim()) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required.",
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

function readAuthorizationScheme(request: Request): RequestAuthScheme {
  const authorization = request.headers.get("authorization")?.trim();
  if (!authorization) return null;

  const scheme = authorization.split(/\s+/, 1)[0]?.toLowerCase();
  if (!scheme) return null;
  return scheme === "bearer" ? "bearer" : "other";
}

function readCookieNames(request: Request): string[] {
  const rawCookieHeader = request.headers.get("cookie")?.trim();
  if (!rawCookieHeader) return [];

  return rawCookieHeader
    .split(";")
    .map((part) => part.split("=", 1)[0]?.trim() ?? "")
    .filter(Boolean);
}

export function getRequestAuthTransportDebug(
  request: Request,
): RequestAuthTransportDebug {
  const bearerToken = readBearerAccessToken(request);
  const cookieNames = readCookieNames(request);
  const supabaseCookieNames = cookieNames.filter((name) => name.startsWith("sb-"));

  return {
    hasAuthorizationHeader: request.headers.has("authorization"),
    authorizationScheme: readAuthorizationScheme(request),
    hasBearerToken: bearerToken !== null,
    bearerTokenLength: bearerToken?.length ?? null,
    bearerLooksLikeJwt: bearerToken?.split(".").length === 3,
    hasCookieHeader: request.headers.has("cookie"),
    cookieCount: cookieNames.length,
    supabaseCookieNames,
  };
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
