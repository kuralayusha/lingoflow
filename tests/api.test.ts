// Route handlers are called directly; Supabase is replaced by a fetch stub.
import assert from "node:assert/strict";
import { after, mock, test } from "node:test";

// No cookie session: `cookies()` only works inside a real Next.js request.
mock.module("next/headers", {
  namedExports: { cookies: async () => ({ getAll: () => [], set: () => {} }) },
});

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-test-key";
process.env.GEMINI_API_KEY = "gemini-test-key";
process.env.GEMINI_MODEL = "gemini-test-model";

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
  const valid = headers.get("authorization") === "Bearer good.test.token";
  if (url.includes("/auth/v1/user") && valid) {
    return Response.json({ id: "00000000-0000-0000-0000-000000000001", email: "user@example.com" });
  }
  return Response.json({ message: "invalid token" }, { status: 401 });
};
after(() => {
  globalThis.fetch = realFetch;
});

function post(path: string, token: string, body: unknown) {
  return new Request(`http://app.test${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const protectedPosts = [
  ["translate", () => import("@/app/api/translate/route"), { text: "hello" }],
  ["translate-page", () => import("@/app/api/translate-page/route"), { sentences: ["hello"] }],
  ["tts", () => import("@/app/api/tts/route"), { text: "hello" }],
  ["library/entries", () => import("@/app/api/library/entries/route"), { wordAnalysisId: "x" }],
] as const;

for (const [name, load, body] of protectedPosts) {
  test(`POST /api/${name} rejects an invalid session`, async () => {
    const { POST } = await load();
    const res = await POST(post(`/api/${name}`, "bad.test.token", body));
    assert.equal(res.status, 401);
  });
}

test("POST /api/library/entries requires wordAnalysisId", async () => {
  const { POST } = await import("@/app/api/library/entries/route");
  const res = await POST(post("/api/library/entries", "good.test.token", {}));
  assert.equal(res.status, 400);
});
