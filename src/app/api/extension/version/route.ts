import { withApiAccessLog } from "@/lib/api-access-log";
import { compareSemver } from "@/lib/extension-semver";
import { EXTENSION_PACKAGE_VERSION } from "@/lib/extension-version";
import type { NextRequest } from "next/server";

async function handleExtensionVersionGet(request: Request) {
  void request;
  return Response.json({ latestVersion: EXTENSION_PACKAGE_VERSION });
}

async function handleExtensionVersionPost(req: NextRequest) {
  let clientVersion: string | undefined;
  try {
    const body = (await req.json()) as { clientVersion?: unknown };
    clientVersion =
      typeof body?.clientVersion === "string" ? body.clientVersion : undefined;
  } catch {
    clientVersion = undefined;
  }
  const latest = EXTENSION_PACKAGE_VERSION;
  const trimmed = clientVersion?.trim() ?? "";
  const outdated =
    trimmed !== "" && compareSemver(trimmed, latest) < 0;
  return Response.json({
    latestVersion: latest,
    clientVersion: trimmed === "" ? null : trimmed,
    outdated,
  });
}

export const GET = withApiAccessLog(
  "/api/extension/version",
  handleExtensionVersionGet,
);
export const POST = withApiAccessLog(
  "/api/extension/version",
  handleExtensionVersionPost,
);
