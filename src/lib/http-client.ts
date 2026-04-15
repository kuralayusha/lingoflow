export class HttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function errorFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const error = (payload as { error?: unknown }).error;
  return typeof error === "string" && error.trim() ? error : null;
}

export async function fetchJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, init);
  const payload = await readJsonSafe(response);

  if (!response.ok) {
    throw new HttpError(
      errorFromPayload(payload) ?? `Request failed with status ${response.status}.`,
      response.status,
    );
  }

  return payload as T;
}

export function ensureOkEnvelope<T>(
  payload: unknown,
  fallbackError: string,
): T {
  if (
    typeof payload !== "object" ||
    payload === null ||
    (payload as { ok?: unknown }).ok !== true
  ) {
    const message = errorFromPayload(payload) ?? fallbackError;
    throw new Error(message);
  }
  return payload as T;
}
