export type LogMeta = Record<string, unknown>;

function base(requestId: string, level: string) {
  return {
    t: new Date().toISOString(),
    level,
    requestId,
  };
}

export function createRequestLogger(requestId: string) {
  return {
    info(msg: string, meta?: LogMeta) {
      console.log(
        JSON.stringify({ ...base(requestId, "info"), msg, ...meta }),
      );
    },
    warn(msg: string, meta?: LogMeta) {
      console.warn(
        JSON.stringify({ ...base(requestId, "warn"), msg, ...meta }),
      );
    },
    error(msg: string, err?: unknown, meta?: LogMeta) {
      const error =
        err instanceof Error
          ? { name: err.name, message: err.message, stack: err.stack }
          : { detail: String(err) };
      console.error(
        JSON.stringify({
          ...base(requestId, "error"),
          msg,
          error,
          ...meta,
        }),
      );
    },
  };
}

export function getOrCreateRequestId(request: Request): string {
  return request.headers.get("x-request-id") ?? crypto.randomUUID();
}
