/**
 * Extension console logs — scope + event + detail object at a glance in DevTools.
 * (Separate color label for service worker / content script / side panel.)
 */

export type LfScope = "bg" | "content" | "panel";

type LfLevel = "info" | "warn" | "error";

const LF_BADGE =
  "color:#f5f3ff;background:#5b21b6;padding:2px 7px;border-radius:4px;font-weight:700;font-size:10px;letter-spacing:0.04em";

const SCOPE: Record<
  LfScope,
  { style: string; label: string }
> = {
  bg: {
    style: "color:#7dd3fc;font-weight:600",
    label: "Background",
  },
  content: {
    style: "color:#86efac;font-weight:600",
    label: "Content",
  },
  panel: {
    style: "color:#fcd34d;font-weight:600",
    label: "Side panel",
  },
};

function pickConsole(level: LfLevel): typeof console.info {
  if (level === "warn") return console.warn.bind(console);
  if (level === "error") return console.error.bind(console);
  return console.info.bind(console);
}

/** Preview of long URL / text so a log line does not overflow. */
export function lfPreview(s: string, max = 96): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

function emit(
  level: LfLevel,
  scope: LfScope,
  event: string,
  detail?: Record<string, unknown>,
): void {
  const log = pickConsole(level);
  const { style, label } = SCOPE[scope];
  const hasDetail = detail && Object.keys(detail).length > 0;
  if (hasDetail) {
    log(`%c LingoFlow %c ${label} %c ${event}`, LF_BADGE, style, "color:inherit", detail);
  } else {
    log(`%c LingoFlow %c ${label} %c ${event}`, LF_BADGE, style, "color:inherit");
  }
}

export const lf = {
  info(scope: LfScope, event: string, detail?: Record<string, unknown>): void {
    emit("info", scope, event, detail);
  },
  warn(scope: LfScope, event: string, detail?: Record<string, unknown>): void {
    emit("warn", scope, event, detail);
  },
  error(scope: LfScope, event: string, detail?: Record<string, unknown>): void {
    emit("error", scope, event, detail);
  },
};
