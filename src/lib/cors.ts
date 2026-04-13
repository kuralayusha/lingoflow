/**
 * CORS for browser extensions or cross-origin clients.
 * If EXTENSION_ALLOWED_ORIGINS is empty or *, Allow-Origin is *.
 * If a comma-separated list is set, echo the request Origin when it matches; otherwise use the first entry (dev convenience).
 * Uzantı `credentials: "include"` ile çağırdığında tarayıcı * ile credential’a izin vermez; listeyi (ör. chrome-extension://…) tanımlayın.
 */
export function getCorsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("origin");
  const raw = process.env.EXTENSION_ALLOWED_ORIGINS?.trim();

  const common: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-Request-Id, Authorization",
    "Access-Control-Max-Age": "86400",
  };

  if (!raw || raw === "*") {
    return {
      ...common,
      "Access-Control-Allow-Origin": "*",
    };
  }

  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allow =
    origin && list.includes(origin) ? origin : (list[0] ?? "*");

  const headers: Record<string, string> = {
    ...common,
    "Access-Control-Allow-Origin": allow,
    Vary: "Origin",
  };

  if (allow !== "*") {
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  return headers;
}
