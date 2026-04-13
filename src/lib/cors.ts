/**
 * CORS for browser extensions or cross-origin clients.
 * If EXTENSION_ALLOWED_ORIGINS is empty or *, Allow-Origin is *.
 * If a comma-separated list is set, echo the request Origin when it matches; otherwise use the first entry (dev convenience).
 */
export function getCorsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("origin");
  const raw = process.env.EXTENSION_ALLOWED_ORIGINS?.trim();

  if (!raw || raw === "*") {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, X-Request-Id, Authorization",
      "Access-Control-Max-Age": "86400",
    };
  }

  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allow =
    origin && list.includes(origin) ? origin : (list[0] ?? "*");

  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-Request-Id, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
