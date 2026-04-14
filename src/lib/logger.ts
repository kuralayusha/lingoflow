export type LogMeta = Record<string, unknown>;

const isProduction = process.env.NODE_ENV === "production";

function base(requestId: string, level: string) {
  return {
    t: new Date().toISOString(),
    level,
    requestId,
  };
}

function stringifyPretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function logLine(level: "info" | "warn" | "error", payload: Record<string, unknown>) {
  if (isProduction) {
    const line = JSON.stringify(payload);
    if (level === "warn") console.warn(line);
    else if (level === "error") console.error(line);
    else console.log(line);
    return;
  }

  const { t, requestId, msg, ...rest } = payload;
  const head = `[${String(t)}] [${level.toUpperCase()}] [${String(requestId)}] ${String(msg)}`;
  const detailEntries = Object.entries(rest).filter(([, value]) => value !== undefined);

  if (detailEntries.length === 0) {
    if (level === "warn") console.warn(head);
    else if (level === "error") console.error(head);
    else console.log(head);
    return;
  }

  const details = Object.fromEntries(detailEntries);
  const block = `${head}\n${stringifyPretty(details)}`;
  if (level === "warn") console.warn(block);
  else if (level === "error") console.error(block);
  else console.log(block);
}

export function createRequestLogger(requestId: string) {
  return {
    info(msg: string, meta?: LogMeta) {
      logLine("info", { ...base(requestId, "info"), msg, ...meta });
    },
    warn(msg: string, meta?: LogMeta) {
      logLine("warn", { ...base(requestId, "warn"), msg, ...meta });
    },
    error(msg: string, err?: unknown, meta?: LogMeta) {
      const error =
        err instanceof Error
          ? { name: err.name, message: err.message, stack: err.stack }
          : { detail: String(err) };
      logLine("error", {
        ...base(requestId, "error"),
        msg,
        error,
        ...meta,
      });
    },
  };
}

export function getOrCreateRequestId(request: Request): string {
  return request.headers.get("x-request-id") ?? crypto.randomUUID();
}
