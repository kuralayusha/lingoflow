import { LANGUAGE_OPTIONS } from "../lib/languages";
import { lf, lfPreview } from "./ext-logger";

const STYLE_ID = "lf-yt-subs-style";
const BADGE_ID = "lf-yt-subs-badge";
const TIP_ID = "lf-yt-subs-tip";
const OVERLAY_HOST_ID = "lf-yt-subs-overlay-host";
const CONTROL_HOST_ID = "lf-yt-subs-control";
const MODAL_HOST_ID = "lf-yt-subs-modal";
const LAUNCH_BTN_ID = "lf-yt-subs-launch";

const BATCH_SIZE = 8;
const CONCURRENCY = 3;
const MAX_CUES = 400;
const GLOSS_DEBOUNCE_MS = 120;
const GLOSS_TIMEOUT_MS = 12000;
const YT_SUBS_LOG = "[youtube_subs]";
/** Compact lang list for modal (full LANGUAGE_OPTIONS is long). */
const MODAL_LANG_CODES = [
  "en",
  "de",
  "tr",
  "fr",
  "es",
  "it",
  "pt",
  "nl",
  "pl",
  "ru",
  "uk",
  "ja",
  "ko",
  "zh",
  "ar",
  "hi",
  "sv",
  "da",
  "no",
  "fi",
  "cs",
  "el",
  "he",
  "id",
  "vi",
  "th",
] as const;
/** Public web Innertube key fallback (page ytcfg preferred). */
const INNERTUBE_API_KEY_FALLBACK = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const ANDROID_CLIENT = {
  clientName: "ANDROID",
  clientVersion: "20.10.38",
} as const;

type YtSubsFailCode =
  | "not_watch_page"
  | "no_tracks"
  | "no_video_id"
  | "timedtext_empty"
  | "timedtext_http"
  | "timedtext_parse"
  | "timedtext_fetch"
  | "innertube_fail"
  | "translate_unauthorized"
  | "translate_failed"
  | "cancelled"
  | "unknown";

function ytLog(
  level: "info" | "warn" | "error",
  event: string,
  detail?: Record<string, unknown>,
): void {
  const payload = detail ?? {};
  const line = `${YT_SUBS_LOG} ${event}`;
  if (level === "error") {
    console.error(line, payload);
    lf.error("content", line, payload);
  } else if (level === "warn") {
    console.warn(line, payload);
    lf.warn("content", line, payload);
  } else {
    console.info(line, payload);
    lf.info("content", line, payload);
  }
  try {
    chrome.runtime.sendMessage({
      type: "YOUTUBE_SUBS_LOG",
      level,
      event,
      detail: payload,
    });
  } catch {
    /* silent without a SW */
  }
}

function failUserMessage(code: YtSubsFailCode, extra?: string): string {
  const detail = extra?.trim();
  switch (code) {
    case "not_watch_page":
      return labels.notWatchPage;
    case "no_tracks":
      return labels.noTracks;
    case "cancelled":
      return labels.cancelled;
    case "no_video_id":
      return `${labels.error}: missing video id`;
    case "timedtext_empty":
      return `${labels.error}: caption track empty (timedtext)`;
    case "timedtext_http":
      return `${labels.error}: timedtext HTTP ${detail ?? "?"}`;
    case "timedtext_parse":
      return `${labels.error}: timedtext parse failed`;
    case "timedtext_fetch":
      return `${labels.error}: timedtext fetch failed`;
    case "innertube_fail":
      return `${labels.error}: caption discovery failed`;
    case "translate_unauthorized":
      return `${labels.error}: sign in required (401)`;
    case "translate_failed":
      return `${labels.error}: translate-page failed${detail ? ` (${detail})` : ""}`;
    default:
      return detail ? `${labels.error}: ${detail}` : labels.error;
  }
}

type CaptionTrack = {
  languageCode: string;
  name: string;
  baseUrl: string;
  kind: string | null;
  isAsr: boolean;
};

type RawCue = {
  startMs: number;
  durationMs: number;
  text: string;
};

type DualCue = {
  startMs: number;
  endMs: number;
  mainText: string;
  secondaryText: string;
};

type PreferredLangs = {
  studyLang: string;
  nativeLang: string;
};

type MainMode = "original" | "lang";
type SecondaryMode = "off" | "original" | "lang";

type SessionConfig = {
  track: CaptionTrack;
  trackKey: string;
  mainMode: MainMode;
  mainLang: string;
  secondaryMode: SecondaryMode;
  secondaryLang: string;
};

type ModalDecision = {
  confirmed: boolean;
  trackIndex: number;
  mainMode: MainMode;
  mainLang: string;
  secondaryMode: SecondaryMode;
  secondaryLang: string;
};

type YtLabels = {
  launchButton: string;
  progress: string;
  cancel: string;
  done: string;
  error: string;
  cancelled: string;
  noTracks: string;
  notWatchPage: string;
  modalTitle: string;
  modalHint: string;
  modalConfirm: string;
  modalCancel: string;
  modalTrackLabel: string;
  modalMainLabel: string;
  modalSecondaryLabel: string;
  modalOriginal: string;
  modalOff: string;
  modalLang: string;
  toggleMainOn: string;
  toggleMainOff: string;
  toggleSecondaryOn: string;
  toggleSecondaryOff: string;
  toggleGlossOn: string;
  toggleGlossOff: string;
  clear: string;
  glossLabel: string;
  glossLoading: string;
  glossFailed: string;
  asrSuffix: string;
};

const DEFAULT_YT_LABELS: YtLabels = {
  launchButton: "Subtitles",
  progress: "Subtitles: {done}/{total}",
  cancel: "Cancel",
  done: "Subtitles ready",
  error: "Subtitle translation failed",
  cancelled: "Subtitles cancelled",
  noTracks: "No captions found on this video",
  notWatchPage: "Open a YouTube watch page first",
  modalTitle: "YouTube learning subtitles",
  modalHint:
    "Pick a caption track, then main / optional secondary lines. Settings languages are defaults only.",
  modalConfirm: "Start",
  modalCancel: "Cancel",
  modalTrackLabel: "Caption track",
  modalMainLabel: "Main line",
  modalSecondaryLabel: "Secondary line",
  modalOriginal: "Original (source)",
  modalOff: "Off",
  modalLang: "Translate to…",
  toggleMainOn: "Main line: on",
  toggleMainOff: "Main line: off",
  toggleSecondaryOn: "Secondary: on",
  toggleSecondaryOff: "Secondary: off",
  toggleGlossOn: "Word gloss: on",
  toggleGlossOff: "Word gloss: off",
  clear: "Clear",
  glossLabel: "Gloss",
  glossLoading: "…",
  glossFailed: "Gloss failed",
  asrSuffix: " (auto)",
};

let labels: YtLabels = { ...DEFAULT_YT_LABELS };
let abortRequested = false;
let isRunning = false;
let active = false;
let cues: DualCue[] = [];
let showMain = true;
let showSecondary = true;
let hoverGlossEnabled = true;
let preferredStudyLang = "";
let preferredNativeLang = "en";
let session: SessionConfig | null = null;
let glossTargetLang = "";
let currentCueIndex = -1;
let videoEl: HTMLVideoElement | null = null;
let overlayHost: HTMLElement | null = null;
let badgeEl: HTMLDivElement | null = null;
let tipEl: HTMLDivElement | null = null;
let controlHost: HTMLElement | null = null;
let modalHost: HTMLElement | null = null;
let launchBtn: HTMLButtonElement | null = null;
let tipActiveWord: HTMLElement | null = null;
let glossTimer: number | null = null;
let glossReqSeq = 0;
const glossCache = new Map<string, string>();
let timeHandler: (() => void) | null = null;
let seekHandler: (() => void) | null = null;
let playerUiWatchCleanup: (() => void) | null = null;
let lastOverlayLayoutKey: string | null = null;
let lastFullscreenUi: boolean | null = null;
/** Last good native caption font-size (survives empty inter-cue frames). */
let lastNativeFontPx: number | null = null;

/** Overlay sits above chrome when controls visible; hugs bottom when autohide. */
const OVERLAY_BOTTOM_PAD_ABOVE_CHROME_PX = 10;
const OVERLAY_BOTTOM_HIDDEN_PX = 28;
const OVERLAY_BOTTOM_VISIBLE_FALLBACK_PX = 72;
/** Fallback when native caption font cannot be read (CC off / empty). */
const OVERLAY_MAIN_FS_FRAC = 0.045;
const OVERLAY_MAIN_FS_MIN = 18;
const OVERLAY_MAIN_FS_MAX = 48;
const OVERLAY_SEC_FS_RATIO = 0.78;

function formatProgress(done: number, total: number): string {
  return labels.progress
    .replace("{done}", String(done))
    .replace("{total}", String(total));
}

async function refreshLabels(): Promise<void> {
  try {
    const snap = await chrome.storage.local.get("extensionUi");
    const ui = snap.extensionUi as Record<string, string> | undefined;
    if (!ui || typeof ui !== "object") {
      labels = { ...DEFAULT_YT_LABELS };
      return;
    }
    const pick = (key: string, fallback: string) =>
      typeof ui[key] === "string" && ui[key]!.trim() ? ui[key]!.trim() : fallback;
    labels = {
      launchButton: pick("ytSubsLaunchButton", DEFAULT_YT_LABELS.launchButton),
      progress: pick("ytSubsProgress", DEFAULT_YT_LABELS.progress),
      cancel: pick("ytSubsCancel", DEFAULT_YT_LABELS.cancel),
      done: pick("ytSubsDone", DEFAULT_YT_LABELS.done),
      error: pick("ytSubsError", DEFAULT_YT_LABELS.error),
      cancelled: pick("ytSubsCancelled", DEFAULT_YT_LABELS.cancelled),
      noTracks: pick("ytSubsNoTracks", DEFAULT_YT_LABELS.noTracks),
      notWatchPage: pick("ytSubsNotWatchPage", DEFAULT_YT_LABELS.notWatchPage),
      modalTitle: pick("ytSubsModalTitle", DEFAULT_YT_LABELS.modalTitle),
      modalHint: pick("ytSubsModalHint", DEFAULT_YT_LABELS.modalHint),
      modalConfirm: pick("ytSubsModalConfirm", DEFAULT_YT_LABELS.modalConfirm),
      modalCancel: pick("ytSubsModalCancel", DEFAULT_YT_LABELS.modalCancel),
      modalTrackLabel: pick(
        "ytSubsModalTrackLabel",
        DEFAULT_YT_LABELS.modalTrackLabel,
      ),
      modalMainLabel: pick("ytSubsModalMainLabel", DEFAULT_YT_LABELS.modalMainLabel),
      modalSecondaryLabel: pick(
        "ytSubsModalSecondaryLabel",
        DEFAULT_YT_LABELS.modalSecondaryLabel,
      ),
      modalOriginal: pick("ytSubsModalOriginal", DEFAULT_YT_LABELS.modalOriginal),
      modalOff: pick("ytSubsModalOff", DEFAULT_YT_LABELS.modalOff),
      modalLang: pick("ytSubsModalLang", DEFAULT_YT_LABELS.modalLang),
      toggleMainOn: pick("ytSubsToggleMainOn", DEFAULT_YT_LABELS.toggleMainOn),
      toggleMainOff: pick("ytSubsToggleMainOff", DEFAULT_YT_LABELS.toggleMainOff),
      toggleSecondaryOn: pick(
        "ytSubsToggleSecondaryOn",
        DEFAULT_YT_LABELS.toggleSecondaryOn,
      ),
      toggleSecondaryOff: pick(
        "ytSubsToggleSecondaryOff",
        DEFAULT_YT_LABELS.toggleSecondaryOff,
      ),
      toggleGlossOn: pick("ytSubsToggleGlossOn", DEFAULT_YT_LABELS.toggleGlossOn),
      toggleGlossOff: pick(
        "ytSubsToggleGlossOff",
        DEFAULT_YT_LABELS.toggleGlossOff,
      ),
      clear: pick("ytSubsClear", DEFAULT_YT_LABELS.clear),
      glossLabel: pick("ytSubsGlossLabel", DEFAULT_YT_LABELS.glossLabel),
      glossLoading: pick("ytSubsGlossLoading", DEFAULT_YT_LABELS.glossLoading),
      glossFailed: pick("ytSubsGlossFailed", DEFAULT_YT_LABELS.glossFailed),
      asrSuffix: pick("ytSubsAsrSuffix", DEFAULT_YT_LABELS.asrSuffix),
    };
  } catch {
    labels = { ...DEFAULT_YT_LABELS };
  }
}

export function isYouTubeWatchPage(): boolean {
  const host = location.hostname.replace(/^www\./, "");
  if (host !== "youtube.com" && host !== "m.youtube.com") return false;
  return location.pathname === "/watch" || location.pathname.startsWith("/watch");
}

function getVideoId(): string | null {
  const v = new URLSearchParams(location.search).get("v");
  return v && v.trim() ? v.trim() : null;
}

function normalizeLang(code: string): string {
  return code.trim().toLowerCase().replace("_", "-").slice(0, 16);
}

function langBase(code: string): string {
  return normalizeLang(code).split("-")[0] ?? "";
}

function langsMatch(a: string, b: string): boolean {
  const na = normalizeLang(a);
  const nb = normalizeLang(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  return langBase(na) === langBase(nb);
}

async function getPreferredLangs(): Promise<PreferredLangs> {
  const snap = await chrome.storage.local.get("extensionSettingsPanelCache");
  const panel = snap.extensionSettingsPanelCache as
    | { sourceLanguage?: string | null; targetLanguage?: string }
    | undefined;
  const study =
    typeof panel?.sourceLanguage === "string" && panel.sourceLanguage.trim()
      ? normalizeLang(panel.sourceLanguage)
      : "";
  const native =
    typeof panel?.targetLanguage === "string" && panel.targetLanguage.trim()
      ? normalizeLang(panel.targetLanguage)
      : "en";
  return {
    studyLang: study.length >= 2 ? study : "",
    nativeLang: native.length >= 2 ? native : "en",
  };
}

function trackKeyOf(t: CaptionTrack): string {
  const kind = t.kind?.trim() || (t.isAsr ? "asr" : "manual");
  return `${normalizeLang(t.languageCode)}|${kind}`;
}

function langLabel(code: string): string {
  const base = langBase(code);
  const hit = LANGUAGE_OPTIONS.find((o) => o.code === base || o.code === code);
  return hit ? `${hit.label} (${hit.code})` : code;
}

function modalLangOptions(extra?: string): { code: string; label: string }[] {
  const codes = new Set<string>([...MODAL_LANG_CODES]);
  if (extra && extra.length >= 2) codes.add(langBase(extra) || extra);
  if (preferredStudyLang) codes.add(langBase(preferredStudyLang) || preferredStudyLang);
  if (preferredNativeLang) codes.add(langBase(preferredNativeLang) || preferredNativeLang);
  return [...codes]
    .map((code) => ({ code, label: langLabel(code) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function trackDisplayName(t: CaptionTrack): string {
  const base = t.name || t.languageCode;
  return t.isAsr ? `${base}${labels.asrSuffix}` : base;
}

function readYtcfgString(key: string): string | null {
  const re = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`);
  const scripts = Array.from(document.querySelectorAll("script"));
  for (const s of scripts) {
    const text = s.textContent ?? "";
    if (!text.includes(key)) continue;
    const m = text.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

function readPlayerResponse(): unknown | null {
  // Isolated world: page `window.ytInitialPlayerResponse` is usually invisible.
  const w = window as unknown as {
    ytInitialPlayerResponse?: unknown;
  };
  if (w.ytInitialPlayerResponse && typeof w.ytInitialPlayerResponse === "object") {
    return w.ytInitialPlayerResponse;
  }
  const scripts = Array.from(document.querySelectorAll("script"));
  const re =
    /ytInitialPlayerResponse\s*=\s*(\{[\s\S]+?\})\s*;\s*(?:var\s+(?:meta|head)|<\/script|\n)/;
  for (const s of scripts) {
    const text = s.textContent ?? "";
    if (!text.includes("ytInitialPlayerResponse")) continue;
    const m = text.match(re);
    if (!m?.[1]) continue;
    try {
      return JSON.parse(m[1]) as unknown;
    } catch (e) {
      ytLog("warn", "player_response_json_parse", {
        error: e instanceof Error ? e.message : String(e),
        snippet: lfPreview(m[1], 120),
      });
    }
  }
  return null;
}

function extractTracksFromPlayer(player: unknown): CaptionTrack[] {
  if (!player || typeof player !== "object") return [];
  const captions = (player as { captions?: unknown }).captions;
  if (!captions || typeof captions !== "object") return [];
  const list = (
    captions as {
      playerCaptionsTracklistRenderer?: { captionTracks?: unknown };
    }
  ).playerCaptionsTracklistRenderer?.captionTracks;
  if (!Array.isArray(list)) return [];
  const out: CaptionTrack[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const baseUrl = typeof o.baseUrl === "string" ? o.baseUrl : "";
    const languageCode =
      typeof o.languageCode === "string" ? o.languageCode.trim() : "";
    if (!baseUrl || !languageCode) continue;
    let name = languageCode;
    const nameObj = o.name;
    if (nameObj && typeof nameObj === "object") {
      const n = nameObj as { simpleText?: unknown; runs?: unknown };
      if (typeof n.simpleText === "string" && n.simpleText.trim()) {
        name = n.simpleText.trim();
      } else if (Array.isArray(n.runs)) {
        name = n.runs
          .map((r) =>
            r && typeof r === "object" && typeof (r as { text?: unknown }).text === "string"
              ? String((r as { text: string }).text)
              : "",
          )
          .join("")
          .trim() || languageCode;
      }
    }
    const kind = typeof o.kind === "string" ? o.kind : null;
    const isAsr = kind === "asr" || (typeof o.vssId === "string" && o.vssId.startsWith("a."));
    out.push({ languageCode, name, baseUrl, kind, isAsr });
  }
  return out;
}

async function discoverViaInnertubeAndroid(
  videoId: string,
): Promise<CaptionTrack[]> {
  const apiKey =
    readYtcfgString("INNERTUBE_API_KEY") ?? INNERTUBE_API_KEY_FALLBACK;
  const endpoint = `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}&prettyPrint=false`;
  const body = {
    context: {
      client: {
        clientName: ANDROID_CLIENT.clientName,
        clientVersion: ANDROID_CLIENT.clientVersion,
        hl: "en",
        gl: "US",
      },
    },
    videoId,
  };

  const tryFetch = async (
    label: string,
    doFetch: () => Promise<Response>,
  ): Promise<CaptionTrack[] | null> => {
    try {
      const res = await doFetch();
      const text = await res.text();
      if (!res.ok) {
        ytLog("warn", "innertube_http", {
          via: label,
          status: res.status,
          body: lfPreview(text, 180),
          videoId,
        });
        return null;
      }
      if (!text.trim()) {
        ytLog("warn", "innertube_empty_body", { via: label, videoId });
        return null;
      }
      let json: unknown;
      try {
        json = JSON.parse(text) as unknown;
      } catch (e) {
        ytLog("warn", "innertube_json_parse", {
          via: label,
          error: e instanceof Error ? e.message : String(e),
          body: lfPreview(text, 180),
        });
        return null;
      }
      const tracks = extractTracksFromPlayer(json);
      ytLog("info", "innertube_tracks", {
        via: label,
        videoId,
        count: tracks.length,
        langs: tracks.map((t) => t.languageCode).slice(0, 12),
      });
      return tracks;
    } catch (e) {
      ytLog("warn", "innertube_fetch_error", {
        via: label,
        error: e instanceof Error ? e.message : String(e),
        videoId,
      });
      return null;
    }
  };

  const fromPage = await tryFetch("content", () =>
    fetch(endpoint, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-YouTube-Client-Name": "3",
        "X-YouTube-Client-Version": ANDROID_CLIENT.clientVersion,
      },
      body: JSON.stringify(body),
    }),
  );
  if (fromPage && fromPage.length > 0) return fromPage;

  const fromBg = await new Promise<CaptionTrack[] | null>((resolve) => {
    try {
      chrome.runtime.sendMessage(
        {
          type: "YOUTUBE_INNERTUBE_PLAYER",
          videoId,
          apiKey,
        },
        (resp: { ok?: boolean; player?: unknown; error?: string } | undefined) => {
          if (chrome.runtime.lastError) {
            ytLog("warn", "innertube_bg_no_response", {
              message: chrome.runtime.lastError.message,
            });
            resolve(null);
            return;
          }
          if (!resp?.ok) {
            ytLog("warn", "innertube_bg_fail", { error: resp?.error ?? "unknown" });
            resolve(null);
            return;
          }
          resolve(extractTracksFromPlayer(resp.player));
        },
      );
    } catch (e) {
      ytLog("warn", "innertube_bg_send_error", {
        error: e instanceof Error ? e.message : String(e),
      });
      resolve(null);
    }
  });
  if (fromBg && fromBg.length > 0) {
    ytLog("info", "innertube_tracks", {
      via: "background",
      videoId,
      count: fromBg.length,
      langs: fromBg.map((t) => t.languageCode).slice(0, 12),
    });
    return fromBg;
  }
  return fromPage ?? fromBg ?? [];
}

async function discoverCaptionTracks(): Promise<CaptionTrack[]> {
  const videoId = getVideoId();
  if (videoId) {
    const androidTracks = await discoverViaInnertubeAndroid(videoId);
    if (androidTracks.length > 0) return androidTracks;
  } else {
    ytLog("warn", "discover_no_video_id", { href: location.href });
  }

  const fromWindow = extractTracksFromPlayer(readPlayerResponse());
  if (fromWindow.length > 0) {
    ytLog("info", "tracks_from_page_player", {
      count: fromWindow.length,
      note: "WEB baseUrl may return empty timedtext without pot",
    });
    return fromWindow;
  }

  if (!videoId) return [];
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      credentials: "include",
    });
    const html = await res.text();
    const re =
      /ytInitialPlayerResponse\s*=\s*(\{[\s\S]+?\})\s*;\s*(?:var\s+(?:meta|head)|<\/script|\n)/;
    const m = html.match(re);
    if (!m?.[1]) {
      ytLog("warn", "watch_html_no_player_response", {
        status: res.status,
        htmlLen: html.length,
      });
      return [];
    }
    const tracks = extractTracksFromPlayer(JSON.parse(m[1]) as unknown);
    ytLog("info", "tracks_from_watch_html", { count: tracks.length });
    return tracks;
  } catch (e) {
    ytLog("warn", "caption_track_discovery_failed", {
      error: e instanceof Error ? e.message : String(e),
    });
    return [];
  }
}

/** Append/replace fmt without URLSearchParams (preserves signature encoding). */
function ensureTimedtextFmt(baseUrl: string, fmt: string): string {
  if (/[?&]fmt=/.test(baseUrl)) {
    return baseUrl.replace(/([?&])fmt=[^&]*/g, `$1fmt=${fmt}`);
  }
  const join = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${join}fmt=${fmt}`;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    });
}

function decodeCueText(segs: unknown): string {
  if (!Array.isArray(segs)) return "";
  return segs
    .map((s) =>
      s && typeof s === "object" && typeof (s as { utf8?: unknown }).utf8 === "string"
        ? String((s as { utf8: string }).utf8)
        : "",
    )
    .join("")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseJson3Cues(json: { events?: unknown }): RawCue[] {
  if (!Array.isArray(json.events)) return [];
  const cuesOut: RawCue[] = [];
  for (const ev of json.events) {
    if (!ev || typeof ev !== "object") continue;
    const e = ev as {
      tStartMs?: unknown;
      dDurationMs?: unknown;
      segs?: unknown;
    };
    if (typeof e.tStartMs !== "number") continue;
    const text = decodeCueText(e.segs);
    if (!text) continue;
    const durationMs =
      typeof e.dDurationMs === "number" && e.dDurationMs > 0
        ? e.dDurationMs
        : 2500;
    cuesOut.push({ startMs: e.tStartMs, durationMs, text });
    if (cuesOut.length >= MAX_CUES) break;
  }
  return cuesOut;
}

function parseXmlCues(xml: string): RawCue[] {
  const cuesOut: RawCue[] = [];
  const re = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && cuesOut.length < MAX_CUES) {
    const attrs = m[1] ?? "";
    const inner = m[2] ?? "";
    const tMatch = /\bt="(\d+)"/.exec(attrs);
    if (!tMatch) continue;
    const dMatch = /\bd="(\d+)"/.exec(attrs);
    const startMs = Number(tMatch[1]);
    if (!Number.isFinite(startMs)) continue;
    const durationMs =
      dMatch && Number.isFinite(Number(dMatch[1])) && Number(dMatch[1]) > 0
        ? Number(dMatch[1])
        : 2500;
    const text = decodeHtmlEntities(
      inner
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/\n+/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
    if (!text) continue;
    cuesOut.push({ startMs, durationMs, text });
  }
  return cuesOut;
}

function parseTimedtextBody(body: string): RawCue[] {
  const trimmed = body.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("{")) {
    try {
      return parseJson3Cues(JSON.parse(trimmed) as { events?: unknown });
    } catch (e) {
      ytLog("warn", "timedtext_json_parse", {
        error: e instanceof Error ? e.message : String(e),
        body: lfPreview(trimmed, 160),
      });
      throw Object.assign(new Error("timedtext_parse"), {
        ytCode: "timedtext_parse" as YtSubsFailCode,
      });
    }
  }
  if (trimmed.includes("<timedtext") || trimmed.includes("<p ")) {
    return parseXmlCues(trimmed);
  }
  ytLog("warn", "timedtext_unknown_body", { body: lfPreview(trimmed, 160) });
  throw Object.assign(new Error("timedtext_parse"), {
    ytCode: "timedtext_parse" as YtSubsFailCode,
  });
}

async function fetchTimedtextBody(url: string): Promise<{
  status: number;
  body: string;
  via: string;
}> {
  try {
    const res = await fetch(url, { credentials: "include" });
    const body = await res.text();
    return { status: res.status, body, via: "content" };
  } catch (e) {
    ytLog("warn", "timedtext_content_fetch_error", {
      error: e instanceof Error ? e.message : String(e),
      url: lfPreview(url, 160),
    });
  }

  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(
        { type: "YOUTUBE_TIMEDTEXT_FETCH", url },
        (resp: { ok?: boolean; status?: number; body?: string; error?: string } | undefined) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (!resp?.ok || typeof resp.body !== "string") {
            reject(new Error(resp?.error ?? "timedtext_bg_fail"));
            return;
          }
          resolve({
            status: resp.status ?? 0,
            body: resp.body,
            via: "background",
          });
        },
      );
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

async function fetchCuesFromTrack(track: CaptionTrack): Promise<RawCue[]> {
  const candidates = [
    ensureTimedtextFmt(track.baseUrl, "srv3"),
    ensureTimedtextFmt(track.baseUrl, "json3"),
    track.baseUrl,
  ];
  // de-dupe
  const urls = [...new Set(candidates)];

  let lastCode: YtSubsFailCode = "timedtext_empty";
  let lastExtra = "";

  for (const url of urls) {
    let status = 0;
    let body = "";
    let via = "content";
    try {
      const got = await fetchTimedtextBody(url);
      status = got.status;
      body = got.body;
      via = got.via;
    } catch (e) {
      lastCode = "timedtext_fetch";
      lastExtra = e instanceof Error ? e.message : String(e);
      ytLog("warn", "timedtext_fetch_failed", {
        url: lfPreview(url, 160),
        error: lastExtra,
        lang: track.languageCode,
      });
      continue;
    }

    ytLog("info", "timedtext_response", {
      via,
      status,
      bodyLen: body.length,
      url: lfPreview(url, 160),
      lang: track.languageCode,
      body: lfPreview(body, 100),
    });

    if (status === 401 || status === 403) {
      lastCode = "timedtext_http";
      lastExtra = String(status);
      ytLog("error", "timedtext_http_error", {
        status,
        url: lfPreview(url, 160),
        body: lfPreview(body, 160),
      });
      continue;
    }
    if (!status || status >= 400) {
      lastCode = "timedtext_http";
      lastExtra = String(status || "?");
      ytLog("error", "timedtext_http_error", {
        status,
        url: lfPreview(url, 160),
        body: lfPreview(body, 160),
      });
      continue;
    }
    if (!body.trim()) {
      lastCode = "timedtext_empty";
      ytLog("warn", "timedtext_empty_body", {
        url: lfPreview(url, 160),
        via,
        note: "WEB timedtext often empty without pot; prefer ANDROID innertube tracks",
      });
      continue;
    }

    try {
      const cuesOut = parseTimedtextBody(body);
      if (cuesOut.length > 0) {
        ytLog("info", "timedtext_cues_ok", {
          count: cuesOut.length,
          lang: track.languageCode,
          via,
        });
        return cuesOut;
      }
      lastCode = "timedtext_empty";
      ytLog("warn", "timedtext_no_cues_parsed", {
        url: lfPreview(url, 160),
        body: lfPreview(body, 160),
      });
    } catch (e) {
      lastCode = "timedtext_parse";
      lastExtra = e instanceof Error ? e.message : String(e);
    }
  }

  const err = new Error(lastCode);
  (err as Error & { ytCode?: YtSubsFailCode; ytExtra?: string }).ytCode =
    lastCode;
  (err as Error & { ytCode?: YtSubsFailCode; ytExtra?: string }).ytExtra =
    lastExtra;
  throw err;
}

function translateBatch(
  sentences: string[],
  targetLang: string,
  sourceLang: string | null,
): Promise<{ translations: string[] | null; error?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: {
      translations: string[] | null;
      error?: string;
    }) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = window.setTimeout(() => {
      finish({ translations: null, error: "timeout" });
    }, GLOSS_TIMEOUT_MS + 4000);

    chrome.runtime.sendMessage(
      {
        type: "PAGE_TRANSLATE_BATCH",
        sentences,
        targetLang,
        sourceLang: sourceLang ?? undefined,
        pageUrl: location.href,
      },
      (resp: { ok?: boolean; translations?: string[]; error?: string } | undefined) => {
        window.clearTimeout(timer);
        if (chrome.runtime.lastError) {
          ytLog("warn", "translate_batch_sw_error", {
            message: chrome.runtime.lastError.message,
          });
          finish({
            translations: null,
            error: chrome.runtime.lastError.message,
          });
          return;
        }
        if (!resp?.ok || !Array.isArray(resp.translations)) {
          ytLog("warn", "translate_batch_failed", {
            error: resp?.error ?? "unknown",
            targetLang,
            sourceLang,
            count: sentences.length,
          });
          finish({ translations: null, error: resp?.error ?? "unknown" });
          return;
        }
        finish({ translations: resp.translations });
      },
    );
  });
}

type VideoCacheCue = {
  startMs: number;
  endMs: number;
  main: string;
  secondary: string;
};

function videoCacheLookup(args: {
  videoId: string;
  sourceTrackKey: string;
  sourceTrackLang: string;
  mainMode: MainMode;
  mainLang: string;
  secondaryMode: SecondaryMode;
  secondaryLang: string;
  sourceCues: RawCue[];
}): Promise<{
  hit: boolean;
  sourceCuesHash?: string;
  cues?: VideoCacheCue[];
  error?: string;
}> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "YOUTUBE_SUBS_CACHE",
        op: "lookup",
        ...args,
        sourceCues: args.sourceCues.map((c) => ({
          startMs: c.startMs,
          durationMs: c.durationMs,
          text: c.text,
        })),
      },
      (resp:
        | {
            ok?: boolean;
            hit?: boolean;
            sourceCuesHash?: string;
            cues?: VideoCacheCue[];
            error?: string;
          }
        | undefined) => {
        if (chrome.runtime.lastError) {
          resolve({
            hit: false,
            error: chrome.runtime.lastError.message,
          });
          return;
        }
        if (!resp?.ok) {
          resolve({ hit: false, error: resp?.error ?? "cache_lookup_failed" });
          return;
        }
        resolve({
          hit: resp.hit === true,
          sourceCuesHash: resp.sourceCuesHash,
          cues: resp.cues,
        });
      },
    );
  });
}

function videoCacheUpsert(args: {
  videoId: string;
  sourceTrackKey: string;
  sourceTrackLang: string;
  mainMode: MainMode;
  mainLang: string;
  secondaryMode: SecondaryMode;
  secondaryLang: string;
  sourceCuesHash?: string;
  sourceCues: RawCue[];
  cues: VideoCacheCue[];
}): Promise<void> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "YOUTUBE_SUBS_CACHE",
        op: "upsert",
        ...args,
        sourceCues: args.sourceCues.map((c) => ({
          startMs: c.startMs,
          durationMs: c.durationMs,
          text: c.text,
        })),
      },
      () => {
        resolve();
      },
    );
  });
}

async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (true) {
      if (abortRequested) return;
      const i = next;
      next += 1;
      if (i >= items.length) return;
      results[i] = await fn(items[i]!, i);
    }
  }
  const n = Math.min(limit, Math.max(1, items.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

async function translateAll(
  texts: string[],
  targetLang: string,
  sourceLang: string | null,
  onProgress: (done: number, total: number) => void,
): Promise<{
  texts: (string | null)[];
  failedBatches: number;
  lastError?: string;
}> {
  const out = texts.map(() => null as string | null);
  if (texts.length === 0) return { texts: out, failedBatches: 0 };
  const batches: { offset: number; slice: string[] }[] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    batches.push({ offset: i, slice: texts.slice(i, i + BATCH_SIZE) });
  }
  let done = 0;
  let failedBatches = 0;
  let lastError: string | undefined;
  await mapPool(batches, CONCURRENCY, async (batch) => {
    if (abortRequested) return;
    const result = await translateBatch(batch.slice, targetLang, sourceLang);
    if (abortRequested) return;
    if (!result.translations) {
      failedBatches += 1;
      lastError = result.error;
      for (let i = 0; i < batch.slice.length; i++) {
        out[batch.offset + i] = batch.slice[i]!;
      }
    } else {
      for (let i = 0; i < batch.slice.length; i++) {
        out[batch.offset + i] =
          result.translations[i]?.trim() || batch.slice[i]!;
      }
    }
    done += batch.slice.length;
    onProgress(done, texts.length);
  });
  return { texts: out, failedBatches, lastError };
}

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
#${BADGE_ID}{
  position:fixed;z-index:2147483646;right:16px;bottom:16px;
  max-width:min(320px,calc(100vw - 32px));
  padding:10px 14px;border-radius:12px;
  background:#0f172a;color:#f8fafc;font:600 13px/1.4 system-ui,sans-serif;
  box-shadow:0 10px 30px rgba(15,23,42,.35);pointer-events:auto;
}
#${BADGE_ID} button{
  margin-top:8px;border:0;border-radius:8px;padding:6px 10px;
  background:#334155;color:#f8fafc;font:600 12px/1 system-ui,sans-serif;cursor:pointer;
}
#${LAUNCH_BTN_ID}{
  position:fixed;z-index:2147483645;right:16px;bottom:16px;
  border:0;border-radius:999px;padding:10px 16px;cursor:pointer;
  background:#0f172a;color:#f8fafc;font:700 12px/1 system-ui,sans-serif;
  box-shadow:0 10px 28px rgba(15,23,42,.4);border:1px solid #1e293b;
  letter-spacing:.02em;
}
#${LAUNCH_BTN_ID}:hover{background:#1e293b;}
#${OVERLAY_HOST_ID}{
  position:absolute;left:50%;bottom:72px;transform:translateX(-50%);
  z-index:60;width:min(84%,840px);max-width:100%;pointer-events:none;
  transition:bottom .18s ease;
  box-sizing:border-box;
}
#${CONTROL_HOST_ID}[hidden]{display:none !important;}
#${TIP_ID}{
  position:fixed;z-index:2147483647;max-width:min(280px,calc(100vw - 16px));
  padding:8px 10px;border-radius:10px;border:1px solid #cbd5e1;
  background:#fff;color:#0f172a;box-shadow:0 8px 24px rgba(15,23,42,.22);
  font:13px/1.4 system-ui,sans-serif;pointer-events:none;
}
#${TIP_ID} .lf-yt-tip__label{
  font-weight:700;font-size:10px;letter-spacing:.04em;text-transform:uppercase;
  color:#64748b;margin-bottom:3px;
}
#${TIP_ID} .lf-yt-tip__text{font-weight:600;color:#0f172a;}
#${TIP_ID}[data-error="1"] .lf-yt-tip__text{color:#b91c1c;font-weight:600;}
#${CONTROL_HOST_ID}{
  position:fixed;z-index:2147483646;right:16px;bottom:16px;
  width:min(260px,calc(100vw - 32px));pointer-events:none;
}
#${MODAL_HOST_ID}{
  position:fixed;inset:0;z-index:2147483647;pointer-events:none;
}
`;
  document.documentElement.appendChild(style);
}

const OVERLAY_SHADOW_CSS = `
:host{all:initial;display:block;width:100%;pointer-events:none;
  font-family:var(--lf-yt-font, "YouTube Noto", Roboto, Arial, Helvetica, sans-serif);}
.wrap{display:flex;flex-direction:column;align-items:center;gap:var(--lf-yt-gap, 4px);width:100%;}
.line{
  display:inline-block;max-width:100%;
  padding:var(--lf-yt-pad-y, 2px) var(--lf-yt-pad-x, 6px);border-radius:0;
  background:rgba(8,8,8,.75);
  box-decoration-break:clone;-webkit-box-decoration-break:clone;
  text-align:center;line-height:var(--lf-yt-lh, 1.3);
}
.main{
  font-size:var(--lf-yt-main-fs, 24px);font-weight:500;color:#facc15;
  pointer-events:auto;text-shadow:none;
}
.secondary{
  font-size:var(--lf-yt-sec-fs, 18px);font-weight:400;color:#93c5fd;
  text-shadow:none;line-height:var(--lf-yt-sec-lh, 1.25);
}
.word{display:inline;cursor:help;border-radius:2px;padding:0 1px;}
.word:hover,.word[data-lf-active="1"]{background:rgba(37,99,235,.45);}
:host([data-main="0"]) .main{display:none;}
:host([data-secondary="0"]) .secondary{display:none;}
`;

function setBadge(text: string, showCancel: boolean): void {
  ensureStyles();
  hideLaunchButton();
  if (!badgeEl) {
    badgeEl = document.createElement("div");
    badgeEl.id = BADGE_ID;
    document.documentElement.appendChild(badgeEl);
  }
  badgeEl.replaceChildren();
  const msg = document.createElement("div");
  msg.textContent = text;
  badgeEl.appendChild(msg);
  if (showCancel) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = labels.cancel;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      abortRequested = true;
      setBadge(labels.cancelled, false);
      hideBadgeSoon();
    });
    badgeEl.appendChild(btn);
  }
}

function hideBadge(): void {
  badgeEl?.remove();
  badgeEl = null;
}

function hideBadgeSoon(ms = 2800): void {
  window.setTimeout(() => {
    if (isRunning) return;
    hideBadge();
    if (!active) ensureLaunchButton();
  }, ms);
}

function hideControl(): void {
  controlHost?.remove();
  controlHost = null;
}

function hideTip(): void {
  tipActiveWord = null;
  glossReqSeq += 1;
  if (glossTimer != null) {
    window.clearTimeout(glossTimer);
    glossTimer = null;
  }
  if (!tipEl) return;
  tipEl.hidden = true;
  tipEl.removeAttribute("data-error");
  tipEl.style.visibility = "";
}

function hideModal(): void {
  modalHost?.remove();
  modalHost = null;
}

function hideOverlay(): void {
  unbindVideo();
  stopPlayerUiWatch();
  overlayHost?.remove();
  overlayHost = null;
  currentCueIndex = -1;
  lastNativeFontPx = null;
}

function getTipEl(): HTMLDivElement {
  ensureStyles();
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.id = TIP_ID;
    tipEl.hidden = true;
    tipEl.setAttribute("role", "tooltip");
    document.documentElement.appendChild(tipEl);
  }
  return tipEl;
}

function positionTip(tip: HTMLElement, clientX: number, clientY: number): void {
  tip.style.left = "0px";
  tip.style.top = "0px";
  tip.style.visibility = "hidden";
  tip.hidden = false;
  const pad = 8;
  let x = clientX + 12;
  let y = clientY + 16;
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  if (x + w > window.innerWidth - pad) x = window.innerWidth - w - pad;
  if (y + h > window.innerHeight - pad) y = window.innerHeight - h - pad;
  if (x < pad) x = pad;
  if (y < pad) y = pad;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
  tip.style.visibility = "visible";
}

function showTip(
  text: string,
  clientX: number,
  clientY: number,
  isError = false,
): void {
  const tip = getTipEl();
  tip.replaceChildren();
  if (isError) tip.setAttribute("data-error", "1");
  else tip.removeAttribute("data-error");
  const label = document.createElement("div");
  label.className = "lf-yt-tip__label";
  label.textContent = labels.glossLabel;
  const body = document.createElement("div");
  body.className = "lf-yt-tip__text";
  body.textContent = text;
  tip.append(label, body);
  positionTip(tip, clientX, clientY);
}

function resolveGlossTargetLang(cfg: SessionConfig): string {
  if (cfg.secondaryMode === "lang" && cfg.secondaryLang) {
    return normalizeLang(cfg.secondaryLang);
  }
  if (cfg.secondaryMode === "original") {
    return normalizeLang(cfg.track.languageCode);
  }
  return preferredNativeLang || "en";
}

function glossCacheKey(word: string): string {
  const src = session?.mainLang ?? "";
  return `${normalizeLang(src)}|${normalizeLang(glossTargetLang)}|${word.trim().toLowerCase()}`;
}

function cleanGlossWord(word: string): string {
  return word
    .replace(
      /^[\s.,!?;:'"«»„""''()[\]{}…—–\-]+|[\s.,!?;:'"«»„""''()[\]{}…—–\-]+$/g,
      "",
    )
    .trim();
}

function isUselessGloss(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (/^[.…·•]+$/.test(t)) return true;
  if (t === "..." || t === "…" || t === "‥") return true;
  return false;
}

async function requestGloss(word: string): Promise<{
  text: string | null;
  error?: string;
  cached?: boolean;
}> {
  const cleaned = cleanGlossWord(word);
  if (!cleaned) {
    ytLog("info", "gloss_skip_empty", { word });
    return { text: null, error: "empty" };
  }
  if (!session) {
    ytLog("warn", "gloss_no_session", {});
    return { text: null, error: "no_session" };
  }
  const sourceLang = normalizeLang(session.mainLang);
  const targetLang = normalizeLang(glossTargetLang);
  if (!targetLang || langsMatch(sourceLang, targetLang)) {
    ytLog("info", "gloss_same_lang", { sourceLang, targetLang, cleaned });
    return { text: cleaned };
  }

  const key = glossCacheKey(cleaned);
  const hit = glossCache.get(key);
  if (hit) {
    ytLog("info", "gloss_hit", { cleaned, targetLang });
    return { text: hit, cached: true };
  }

  ytLog("info", "gloss_miss", { cleaned, sourceLang, targetLang });
  const timed = await Promise.race([
    translateBatch([cleaned], targetLang, sourceLang),
    new Promise<{ translations: null; error: string }>((resolve) => {
      window.setTimeout(
        () => resolve({ translations: null, error: "timeout" }),
        GLOSS_TIMEOUT_MS,
      );
    }),
  ]);

  if (!timed.translations) {
    ytLog("warn", "gloss_fail", {
      cleaned,
      error: timed.error ?? "unknown",
      sourceLang,
      targetLang,
    });
    return { text: null, error: timed.error ?? "fail" };
  }
  const tr = timed.translations[0]?.trim() ?? "";
  if (isUselessGloss(tr)) {
    ytLog("warn", "gloss_empty_translation", { cleaned, tr });
    return { text: null, error: "empty_translation" };
  }
  glossCache.set(key, tr);
  ytLog("info", "gloss_ok", { cleaned, tr: lfPreview(tr, 60) });
  return { text: tr };
}

function tokenizeStudy(text: string): string[] {
  const parts = text.match(/\S+/g);
  return parts ?? [];
}

function renderControl(): void {
  ensureStyles();
  hideBadge();
  hideLaunchButton();

  if (!controlHost) {
    controlHost = document.createElement("div");
    controlHost.id = CONTROL_HOST_ID;
    const shadow = controlHost.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
:host{all:initial;pointer-events:none;}
.panel{
  pointer-events:auto;display:flex;flex-direction:column;gap:8px;
  padding:12px 14px;border-radius:14px;background:#0f172a;color:#f8fafc;
  font:600 12px/1.35 system-ui,-apple-system,sans-serif;
  box-shadow:0 12px 32px rgba(15,23,42,.4);border:1px solid #1e293b;
}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.label{font-weight:600;color:#cbd5e1;font-size:11px;}
.toggle{
  appearance:none;border:0;border-radius:999px;padding:6px 12px;cursor:pointer;
  background:#334155;color:#f8fafc;font:600 11px/1 system-ui,sans-serif;white-space:nowrap;
}
.toggle[aria-pressed="true"]{background:#2563eb;}
.clear{
  appearance:none;border:0;border-radius:8px;padding:8px 10px;cursor:pointer;
  background:#7f1d1d;color:#fef2f2;font:600 11px/1 system-ui,sans-serif;width:100%;
}
`;
    shadow.appendChild(style);
    const panel = document.createElement("div");
    panel.className = "panel";
    shadow.appendChild(panel);
    document.documentElement.appendChild(controlHost);
  }

  const shadow = controlHost.shadowRoot;
  const panel = shadow?.querySelector(".panel");
  if (!panel) return;
  panel.replaceChildren();

  const mkToggle = (
    labelText: string,
    pressed: boolean,
    onText: string,
    offText: string,
    onClick: () => void,
  ) => {
    const row = document.createElement("div");
    row.className = "row";
    const lab = document.createElement("span");
    lab.className = "label";
    lab.textContent = labelText;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toggle";
    btn.setAttribute("aria-pressed", pressed ? "true" : "false");
    btn.textContent = pressed ? onText : offText;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    row.append(lab, btn);
    return row;
  };

  panel.append(
    mkToggle("Main", showMain, labels.toggleMainOn, labels.toggleMainOff, () => {
      showMain = !showMain;
      syncOverlayFlags();
      renderControl();
    }),
    mkToggle(
      "Secondary",
      showSecondary,
      labels.toggleSecondaryOn,
      labels.toggleSecondaryOff,
      () => {
        showSecondary = !showSecondary;
        syncOverlayFlags();
        renderControl();
      },
    ),
    mkToggle(
      "Gloss",
      hoverGlossEnabled,
      labels.toggleGlossOn,
      labels.toggleGlossOff,
      () => {
        hoverGlossEnabled = !hoverGlossEnabled;
        if (!hoverGlossEnabled) hideTip();
        paintCurrentCue(true);
        renderControl();
      },
    ),
  );

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "clear";
  clearBtn.textContent = labels.clear;
  clearBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearYoutubeSubtitles();
  });
  panel.appendChild(clearBtn);
  syncFullscreenUi();
}

function syncOverlayFlags(): void {
  if (!overlayHost) return;
  overlayHost.dataset.main = showMain ? "1" : "0";
  overlayHost.dataset.secondary = showSecondary ? "1" : "0";
}

function findPlayerHost(): HTMLElement | null {
  const candidates = [
    document.querySelector<HTMLElement>("#movie_player"),
    document.querySelector<HTMLElement>(".html5-video-player"),
    document.querySelector<HTMLElement>("#player"),
  ];
  for (const c of candidates) {
    if (c) return c;
  }
  return null;
}

function isYtFullscreen(): boolean {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    mozFullScreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  if (
    document.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement
  ) {
    return true;
  }
  const player = findPlayerHost();
  if (!player) return false;
  return (
    player.classList.contains("ytp-fullscreen") ||
    player.classList.contains("ytp-fullscreen-legacy") ||
    !!player.closest(".ytp-fullscreen")
  );
}

function areYtControlsVisible(player: HTMLElement): boolean {
  if (player.classList.contains("ytp-autohide")) return false;
  const chrome = player.querySelector<HTMLElement>(".ytp-chrome-bottom");
  if (!chrome) return true;
  const cs = getComputedStyle(chrome);
  if (cs.display === "none" || cs.visibility === "hidden") return false;
  const opacity = Number.parseFloat(cs.opacity);
  if (Number.isFinite(opacity) && opacity < 0.08) return false;
  if (chrome.offsetHeight < 8) return false;
  // Chrome often slides down via transform when hiding.
  const transform = cs.transform;
  if (transform && transform !== "none") {
    const m = /matrix\(([^)]+)\)/.exec(transform);
    if (m?.[1]) {
      const parts = m[1].split(",").map((s) => Number.parseFloat(s.trim()));
      const ty = parts[5];
      if (typeof ty === "number" && Number.isFinite(ty) && ty > 20) return false;
    }
  }
  return true;
}

function measureChromeBottomPx(player: HTMLElement | null): number {
  if (!player || !areYtControlsVisible(player)) {
    return OVERLAY_BOTTOM_HIDDEN_PX;
  }
  const chrome = player.querySelector<HTMLElement>(".ytp-chrome-bottom");
  const h = chrome?.offsetHeight ?? 0;
  if (h > 8) return h + OVERLAY_BOTTOM_PAD_ABOVE_CHROME_PX;
  return OVERLAY_BOTTOM_VISIBLE_FALLBACK_PX;
}

function parseCssPx(value: string): number | null {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

function measureNativeCaptionFontPx(player: HTMLElement): number | null {
  const textEl =
    player.querySelector<HTMLElement>(".ytp-caption-segment") ??
    player.querySelector<HTMLElement>(".captions-text") ??
    player.querySelector<HTMLElement>(
      ".ytp-caption-window-container .caption-visual-line",
    ) ??
    player.querySelector<HTMLElement>(
      ".ytp-caption-window-container .caption-window",
    ) ??
    player.querySelector<HTMLElement>(
      ".ytp-caption-window-container .ytp-caption-window",
    );
  if (!textEl) return lastNativeFontPx;

  const cs = getComputedStyle(textEl);
  let fontSizePx = parseCssPx(cs.fontSize);
  if (!fontSizePx || fontSizePx < 8) {
    fontSizePx = lastNativeFontPx ?? 0;
  }
  if (!fontSizePx || fontSizePx < 8) return lastNativeFontPx;

  lastNativeFontPx = fontSizePx;
  return fontSizePx;
}

function fallbackMainFontPx(playerHeight: number): number {
  return Math.round(
    Math.max(
      OVERLAY_MAIN_FS_MIN,
      Math.min(OVERLAY_MAIN_FS_MAX, playerHeight * OVERLAY_MAIN_FS_FRAC),
    ),
  );
}

function applyOverlayTypography(host: HTMLElement, mainFs: number): void {
  const secFs = Math.max(12, Math.round(mainFs * OVERLAY_SEC_FS_RATIO));
  host.style.setProperty("--lf-yt-main-fs", `${mainFs}px`);
  host.style.setProperty("--lf-yt-sec-fs", `${secFs}px`);
  const padY = Math.max(1, Math.round(mainFs * 0.08));
  const padX = Math.max(4, Math.round(mainFs * 0.22));
  host.style.setProperty("--lf-yt-pad-y", `${padY}px`);
  host.style.setProperty("--lf-yt-pad-x", `${padX}px`);
  host.style.setProperty(
    "--lf-yt-gap",
    `${Math.max(2, Math.round(mainFs * 0.12))}px`,
  );
}

function syncOverlayLayout(): void {
  if (!overlayHost) return;
  const player = findPlayerHost();
  const bottomPx = measureChromeBottomPx(player);

  let mainFs: number;
  if (player) {
    const nativeFs = measureNativeCaptionFontPx(player);
    if (nativeFs) {
      mainFs = nativeFs;
    } else {
      const playerHeight = player.getBoundingClientRect().height;
      mainFs = fallbackMainFontPx(playerHeight);
    }
  } else {
    mainFs = OVERLAY_MAIN_FS_MIN;
  }

  const key = `${bottomPx}|${mainFs}`;
  if (lastOverlayLayoutKey === key) return;
  lastOverlayLayoutKey = key;

  // Position: chrome-bottom / autohide only (0.1.7). Clear any leftover native lock.
  overlayHost.style.bottom = `${bottomPx}px`;
  overlayHost.style.left = "";
  overlayHost.style.width = "";
  overlayHost.style.transform = "";
  overlayHost.style.top = "auto";
  applyOverlayTypography(overlayHost, mainFs);
}

function syncFullscreenUi(): void {
  const fs = isYtFullscreen();
  if (lastFullscreenUi === fs) {
    if (controlHost) controlHost.hidden = fs;
    return;
  }
  lastFullscreenUi = fs;
  if (controlHost) controlHost.hidden = fs;
}

function syncPlayerUi(): void {
  syncFullscreenUi();
  syncOverlayLayout();
}

function stopPlayerUiWatch(): void {
  playerUiWatchCleanup?.();
  playerUiWatchCleanup = null;
  lastOverlayLayoutKey = null;
  lastFullscreenUi = null;
}

function startPlayerUiWatch(): void {
  stopPlayerUiWatch();
  const onFs = () => syncPlayerUi();
  document.addEventListener("fullscreenchange", onFs);
  document.addEventListener(
    "webkitfullscreenchange",
    onFs as EventListener,
  );

  const observers: MutationObserver[] = [];
  const observeAttrs = (el: Element) => {
    const mo = new MutationObserver(() => syncPlayerUi());
    mo.observe(el, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    observers.push(mo);
  };

  const player = findPlayerHost();
  if (player) {
    observeAttrs(player);
    const chrome = player.querySelector(".ytp-chrome-bottom");
    if (chrome) observeAttrs(chrome);
  }

  // Chrome opacity/height often animates without class flips — light poll.
  const interval = window.setInterval(() => syncPlayerUi(), 200);
  syncPlayerUi();

  playerUiWatchCleanup = () => {
    document.removeEventListener("fullscreenchange", onFs);
    document.removeEventListener(
      "webkitfullscreenchange",
      onFs as EventListener,
    );
    for (const mo of observers) mo.disconnect();
    window.clearInterval(interval);
  };
}

function findVideo(): HTMLVideoElement | null {
  return (
    document.querySelector<HTMLVideoElement>(
      "#movie_player video.html5-main-video",
    ) ??
    document.querySelector<HTMLVideoElement>("video.html5-main-video") ??
    document.querySelector<HTMLVideoElement>("video")
  );
}

function unbindVideo(): void {
  if (videoEl && timeHandler) {
    videoEl.removeEventListener("timeupdate", timeHandler);
  }
  if (videoEl && seekHandler) {
    videoEl.removeEventListener("seeked", seekHandler);
  }
  videoEl = null;
  timeHandler = null;
  seekHandler = null;
}

function bindVideo(): void {
  unbindVideo();
  videoEl = findVideo();
  if (!videoEl) return;
  timeHandler = () => paintCurrentCue(false);
  seekHandler = () => paintCurrentCue(true);
  videoEl.addEventListener("timeupdate", timeHandler);
  videoEl.addEventListener("seeked", seekHandler);
}

function ensureOverlayHost(): HTMLElement | null {
  ensureStyles();
  const host = findPlayerHost();
  if (!host) return null;
  if (getComputedStyle(host).position === "static") {
    host.style.position = "relative";
  }
  if (!overlayHost) {
    overlayHost = document.createElement("div");
    overlayHost.id = OVERLAY_HOST_ID;
    const shadow = overlayHost.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = OVERLAY_SHADOW_CSS;
    const wrap = document.createElement("div");
    wrap.className = "wrap";
    shadow.append(style, wrap);
    host.appendChild(overlayHost);
  } else if (overlayHost.parentElement !== host) {
    host.appendChild(overlayHost);
  }
  syncOverlayFlags();
  syncOverlayLayout();
  return overlayHost;
}

function wireWord(span: HTMLSpanElement): void {
  span.addEventListener("pointerenter", (e) => {
    if (!hoverGlossEnabled) return;
    tipActiveWord?.removeAttribute("data-lf-active");
    tipActiveWord = span;
    span.setAttribute("data-lf-active", "1");
    const word = span.dataset.lfWord ?? span.textContent ?? "";
    const reqId = ++glossReqSeq;
    showTip(labels.glossLoading, e.clientX, e.clientY, false);
    if (glossTimer != null) window.clearTimeout(glossTimer);
    const x = e.clientX;
    const y = e.clientY;
    glossTimer = window.setTimeout(() => {
      void requestGloss(word)
        .then((result) => {
          if (reqId !== glossReqSeq || tipActiveWord !== span) {
            ytLog("info", "gloss_stale", {
              word: cleanGlossWord(word),
              reqId,
              current: glossReqSeq,
            });
            return;
          }
          if (!span.isConnected) {
            ytLog("info", "gloss_detached", { word: cleanGlossWord(word) });
            return;
          }
          if (result.text) {
            showTip(result.text, x, y, false);
            return;
          }
          showTip(
            result.error === "timeout"
              ? `${labels.glossFailed} (timeout)`
              : labels.glossFailed,
            x,
            y,
            true,
          );
        })
        .catch((err) => {
          ytLog("error", "gloss_exception", {
            error: err instanceof Error ? err.message : String(err),
          });
          if (reqId !== glossReqSeq || tipActiveWord !== span) return;
          showTip(labels.glossFailed, x, y, true);
        });
    }, GLOSS_DEBOUNCE_MS);
  });
  span.addEventListener("pointerleave", () => {
    if (tipActiveWord === span) {
      span.removeAttribute("data-lf-active");
      hideTip();
    }
  });
  span.addEventListener("pointermove", (e) => {
    if (!hoverGlossEnabled || tipActiveWord !== span) return;
    const tip = getTipEl();
    if (!tip.hidden) positionTip(tip, e.clientX, e.clientY);
  });
}

function paintCurrentCue(force: boolean): void {
  const host = ensureOverlayHost();
  if (!host) return;
  const shadow = host.shadowRoot;
  const wrap = shadow?.querySelector(".wrap");
  if (!wrap) return;
  if (!videoEl) bindVideo();
  if (!videoEl) return;

  const tMs = Math.floor(videoEl.currentTime * 1000);
  let idx = -1;
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i]!;
    if (tMs >= c.startMs && tMs < c.endMs) {
      idx = i;
      break;
    }
  }
  if (!force && idx === currentCueIndex) return;
  currentCueIndex = idx;
  hideTip();
  wrap.replaceChildren();
  if (idx < 0) return;

  const cue = cues[idx]!;
  const mainLine = document.createElement("div");
  mainLine.className = "line main";
  if (hoverGlossEnabled) {
    const tokens = tokenizeStudy(cue.mainText);
    tokens.forEach((tok, i) => {
      const span = document.createElement("span");
      span.className = "word";
      span.dataset.lfWord = tok;
      span.textContent = tok;
      wireWord(span);
      mainLine.appendChild(span);
      if (i < tokens.length - 1) {
        mainLine.appendChild(document.createTextNode(" "));
      }
    });
  } else {
    mainLine.textContent = cue.mainText;
  }

  wrap.appendChild(mainLine);
  if (cue.secondaryText.trim()) {
    const secondaryLine = document.createElement("div");
    secondaryLine.className = "line secondary";
    secondaryLine.textContent = cue.secondaryText;
    wrap.appendChild(secondaryLine);
  }
  syncOverlayFlags();
}

function defaultModalSelection(
  tracks: CaptionTrack[],
  defaultTrackIndex: number,
): {
  mainMode: MainMode;
  mainLang: string;
  secondaryMode: SecondaryMode;
  secondaryLang: string;
} {
  const track = tracks[defaultTrackIndex] ?? tracks[0]!;
  const trackLang = normalizeLang(track.languageCode);
  const study = preferredStudyLang;
  const native = preferredNativeLang || "en";

  if (study && langsMatch(trackLang, study)) {
    return {
      mainMode: "original",
      mainLang: trackLang,
      secondaryMode: "lang",
      secondaryLang: native,
    };
  }
  if (study) {
    return {
      mainMode: "lang",
      mainLang: study,
      secondaryMode: "original",
      secondaryLang: trackLang,
    };
  }
  return {
    mainMode: "original",
    mainLang: trackLang,
    secondaryMode: "lang",
    secondaryLang: native,
  };
}

function showModal(opts: {
  tracks: CaptionTrack[];
  defaultTrackIndex: number;
}): Promise<ModalDecision> {
  return new Promise((resolve) => {
    ensureStyles();
    hideModal();
    const defaults = defaultModalSelection(opts.tracks, opts.defaultTrackIndex);

    modalHost = document.createElement("div");
    modalHost.id = MODAL_HOST_ID;
    const shadow = modalHost.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
:host{all:initial;pointer-events:none;}
.backdrop{
  pointer-events:auto;position:fixed;inset:0;background:rgba(15,23,42,.55);
  display:flex;align-items:center;justify-content:center;padding:16px;
}
.card{
  width:min(440px,100%);background:#fff;color:#0f172a;border-radius:16px;
  padding:18px 18px 14px;box-shadow:0 20px 50px rgba(15,23,42,.35);
  font:14px/1.45 system-ui,-apple-system,sans-serif;
  max-height:min(90vh,640px);overflow:auto;
}
h2{margin:0 0 8px;font-size:16px;font-weight:800;}
.hint{margin:0 0 14px;color:#64748b;font-size:12px;}
label.field{
  display:block;font-size:11px;font-weight:700;color:#64748b;margin:0 0 6px;
  text-transform:uppercase;letter-spacing:.04em;
}
select, .mode{
  width:100%;padding:8px 10px;border-radius:10px;border:1px solid #cbd5e1;
  font:13px/1.3 system-ui,sans-serif;margin-bottom:10px;background:#f8fafc;
}
.modes{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}
.modes button{
  appearance:none;border:1px solid #cbd5e1;border-radius:999px;padding:6px 10px;
  background:#f8fafc;color:#0f172a;font:600 11px/1 system-ui,sans-serif;cursor:pointer;
}
.modes button[aria-pressed="true"]{background:#2563eb;border-color:#2563eb;color:#fff;}
.lang-wrap{margin-bottom:12px;}
.lang-wrap[hidden]{display:none;}
.actions{display:flex;gap:8px;justify-content:flex-end;margin-top:8px;}
.actions button{
  appearance:none;border:0;border-radius:10px;padding:8px 14px;cursor:pointer;
  font:700 12px/1 system-ui,sans-serif;
}
.secondary{background:#e2e8f0;color:#0f172a;}
.primary{background:#2563eb;color:#fff;}
.primary:disabled{opacity:.45;cursor:not-allowed;}
`;
    shadow.appendChild(style);

    const backdrop = document.createElement("div");
    backdrop.className = "backdrop";
    const card = document.createElement("div");
    card.className = "card";

    const title = document.createElement("h2");
    title.textContent = labels.modalTitle;
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = labels.modalHint;

    const trackLab = document.createElement("label");
    trackLab.className = "field";
    trackLab.textContent = labels.modalTrackLabel;
    const trackSelect = document.createElement("select");
    opts.tracks.forEach((t, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = trackDisplayName(t);
      if (i === opts.defaultTrackIndex) opt.selected = true;
      trackSelect.appendChild(opt);
    });

    let mainMode: MainMode = defaults.mainMode;
    let mainLang = defaults.mainLang;
    let secondaryMode: SecondaryMode = defaults.secondaryMode;
    let secondaryLang = defaults.secondaryLang;

    const mainLab = document.createElement("label");
    mainLab.className = "field";
    mainLab.textContent = labels.modalMainLabel;
    const mainModes = document.createElement("div");
    mainModes.className = "modes";
    const mainOrigBtn = document.createElement("button");
    mainOrigBtn.type = "button";
    mainOrigBtn.textContent = labels.modalOriginal;
    const mainLangBtn = document.createElement("button");
    mainLangBtn.type = "button";
    mainLangBtn.textContent = labels.modalLang;
    mainModes.append(mainOrigBtn, mainLangBtn);
    const mainLangWrap = document.createElement("div");
    mainLangWrap.className = "lang-wrap";
    const mainLangSelect = document.createElement("select");
    mainLangWrap.appendChild(mainLangSelect);

    const secBlock = document.createElement("div");
    const secLab = document.createElement("label");
    secLab.className = "field";
    secLab.textContent = labels.modalSecondaryLabel;
    const secModes = document.createElement("div");
    secModes.className = "modes";
    const secOffBtn = document.createElement("button");
    secOffBtn.type = "button";
    secOffBtn.textContent = labels.modalOff;
    const secOrigBtn = document.createElement("button");
    secOrigBtn.type = "button";
    secOrigBtn.textContent = labels.modalOriginal;
    const secLangBtn = document.createElement("button");
    secLangBtn.type = "button";
    secLangBtn.textContent = labels.modalLang;
    secModes.append(secOffBtn, secOrigBtn, secLangBtn);
    const secLangWrap = document.createElement("div");
    secLangWrap.className = "lang-wrap";
    const secLangSelect = document.createElement("select");
    secLangWrap.appendChild(secLangSelect);
    secBlock.append(secLab, secModes, secLangWrap);

    const actions = document.createElement("div");
    actions.className = "actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "secondary";
    cancel.textContent = labels.modalCancel;
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "primary";
    confirm.textContent = labels.modalConfirm;
    actions.append(cancel, confirm);

    const fillLangSelect = (
      select: HTMLSelectElement,
      selected: string,
      extra?: string,
    ) => {
      const track =
        opts.tracks[Number(trackSelect.value)] ??
        opts.tracks[opts.defaultTrackIndex]!;
      select.replaceChildren();
      for (const o of modalLangOptions(extra ?? track.languageCode)) {
        const opt = document.createElement("option");
        opt.value = o.code;
        opt.textContent = o.label;
        select.appendChild(opt);
      }
      const want = langBase(selected) || selected;
      if (![...select.options].some((o) => o.value === want)) {
        const opt = document.createElement("option");
        opt.value = want;
        opt.textContent = langLabel(want);
        select.appendChild(opt);
      }
      select.value = want;
    };

    const syncUi = () => {
      const track =
        opts.tracks[Number(trackSelect.value)] ??
        opts.tracks[opts.defaultTrackIndex]!;
      const trackLang = normalizeLang(track.languageCode);

      mainOrigBtn.setAttribute(
        "aria-pressed",
        mainMode === "original" ? "true" : "false",
      );
      mainLangBtn.setAttribute(
        "aria-pressed",
        mainMode === "lang" ? "true" : "false",
      );
      mainLangWrap.hidden = mainMode !== "lang";
      if (mainMode === "original") {
        mainLang = trackLang;
      } else {
        fillLangSelect(mainLangSelect, mainLang, trackLang);
        mainLang = mainLangSelect.value;
      }

      secBlock.hidden = false;
      secOffBtn.setAttribute(
        "aria-pressed",
        secondaryMode === "off" ? "true" : "false",
      );
      secOrigBtn.setAttribute(
        "aria-pressed",
        secondaryMode === "original" ? "true" : "false",
      );
      secLangBtn.setAttribute(
        "aria-pressed",
        secondaryMode === "lang" ? "true" : "false",
      );
      secLangWrap.hidden = secondaryMode !== "lang";
      if (secondaryMode === "original") {
        secondaryLang = trackLang;
      } else if (secondaryMode === "lang") {
        fillLangSelect(secLangSelect, secondaryLang, preferredNativeLang);
        secondaryLang = secLangSelect.value;
      } else {
        secondaryLang = "";
      }

      // Secondary opens with main — always visible once main chosen (always true here)
      confirm.disabled = false;
    };

    mainOrigBtn.addEventListener("click", () => {
      mainMode = "original";
      syncUi();
    });
    mainLangBtn.addEventListener("click", () => {
      mainMode = "lang";
      if (!mainLang || langsMatch(mainLang, opts.tracks[Number(trackSelect.value)]?.languageCode ?? "")) {
        mainLang = preferredStudyLang || preferredNativeLang || "en";
      }
      syncUi();
    });
    mainLangSelect.addEventListener("change", () => {
      mainLang = mainLangSelect.value;
    });
    secOffBtn.addEventListener("click", () => {
      secondaryMode = "off";
      syncUi();
    });
    secOrigBtn.addEventListener("click", () => {
      secondaryMode = "original";
      syncUi();
    });
    secLangBtn.addEventListener("click", () => {
      secondaryMode = "lang";
      if (!secondaryLang) secondaryLang = preferredNativeLang || "en";
      syncUi();
    });
    secLangSelect.addEventListener("change", () => {
      secondaryLang = secLangSelect.value;
    });
    trackSelect.addEventListener("change", () => {
      const idx = Number(trackSelect.value) || 0;
      const next = defaultModalSelection(opts.tracks, idx);
      mainMode = next.mainMode;
      mainLang = next.mainLang;
      secondaryMode = next.secondaryMode;
      secondaryLang = next.secondaryLang;
      syncUi();
    });

    card.append(
      title,
      hint,
      trackLab,
      trackSelect,
      mainLab,
      mainModes,
      mainLangWrap,
      secBlock,
      actions,
    );
    backdrop.appendChild(card);
    shadow.appendChild(backdrop);
    document.documentElement.appendChild(modalHost);
    syncUi();

    const finish = (confirmed: boolean) => {
      const trackIndex = Number(trackSelect.value) || 0;
      const track = opts.tracks[trackIndex] ?? opts.tracks[0]!;
      const trackLang = normalizeLang(track.languageCode);
      const resolvedMainLang =
        mainMode === "original" ? trackLang : normalizeLang(mainLangSelect.value || mainLang);
      const resolvedSecLang =
        secondaryMode === "off"
          ? ""
          : secondaryMode === "original"
            ? trackLang
            : normalizeLang(secLangSelect.value || secondaryLang);
      hideModal();
      resolve({
        confirmed,
        trackIndex,
        mainMode,
        mainLang: resolvedMainLang,
        secondaryMode,
        secondaryLang: resolvedSecLang,
      });
    };
    cancel.addEventListener("click", (e) => {
      e.preventDefault();
      finish(false);
    });
    confirm.addEventListener("click", (e) => {
      e.preventDefault();
      finish(true);
    });
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) finish(false);
    });
  });
}

function pickDefaultTrackIndex(
  tracks: CaptionTrack[],
  study: string,
): number {
  if (study) {
    const studyManual = tracks.findIndex(
      (t) => langsMatch(t.languageCode, study) && !t.isAsr,
    );
    if (studyManual >= 0) return studyManual;
    const studyAny = tracks.findIndex((t) => langsMatch(t.languageCode, study));
    if (studyAny >= 0) return studyAny;
  }
  const prefer = ["en", "en-US", "en-GB"];
  for (const p of prefer) {
    const i = tracks.findIndex((t) => langsMatch(t.languageCode, p) && !t.isAsr);
    if (i >= 0) return i;
  }
  for (const p of prefer) {
    const i = tracks.findIndex((t) => langsMatch(t.languageCode, p));
    if (i >= 0) return i;
  }
  const manual = tracks.findIndex((t) => !t.isAsr);
  return manual >= 0 ? manual : 0;
}

function toDualCuesFromCache(cached: VideoCacheCue[]): DualCue[] {
  return cached.map((c) => ({
    startMs: c.startMs,
    endMs: c.endMs,
    mainText: c.main,
    secondaryText: c.secondary,
  }));
}

function toDualCues(
  raw: RawCue[],
  mainTexts: string[],
  secondaryTexts: string[],
): DualCue[] {
  return raw.map((c, i) => ({
    startMs: c.startMs,
    endMs: c.startMs + Math.max(c.durationMs, 400),
    mainText: (mainTexts[i] ?? c.text).trim() || c.text,
    secondaryText: (secondaryTexts[i] ?? "").trim(),
  }));
}

async function buildAndActivate(dual: DualCue[], cfg: SessionConfig): Promise<void> {
  cues = dual;
  session = cfg;
  glossTargetLang = resolveGlossTargetLang(cfg);
  active = true;
  showMain = true;
  showSecondary = cfg.secondaryMode !== "off";
  hoverGlossEnabled = true;
  glossCache.clear();
  ensureOverlayHost();
  bindVideo();
  startPlayerUiWatch();
  paintCurrentCue(true);
  renderControl();
  syncPlayerUi();
  lf.info("content", "YouTube subtitles active", {
    cue: cues.length,
    main: cfg.mainLang,
    secondary: cfg.secondaryMode,
    preview: lfPreview(cues[0]?.mainText ?? "", 80),
  });
  ytLog("info", "overlay_active", {
    cues: cues.length,
    mainMode: cfg.mainMode,
    mainLang: cfg.mainLang,
    secondaryMode: cfg.secondaryMode,
    secondaryLang: cfg.secondaryLang,
    glossTargetLang,
    preview: lfPreview(cues[0]?.mainText ?? "", 80),
  });
}

export function clearYoutubeSubtitles(): void {
  abortRequested = true;
  isRunning = false;
  active = false;
  cues = [];
  session = null;
  glossCache.clear();
  stopPlayerUiWatch();
  hideTip();
  hideBadge();
  hideControl();
  hideModal();
  hideOverlay();
  ensureLaunchButton();
}

function hideLaunchButton(): void {
  launchBtn?.remove();
  launchBtn = null;
}

function ensureLaunchButton(): void {
  if (!isYouTubeWatchPage()) {
    hideLaunchButton();
    return;
  }
  if (active || isRunning || modalHost) {
    hideLaunchButton();
    return;
  }
  ensureStyles();
  if (!launchBtn) {
    launchBtn = document.createElement("button");
    launchBtn.id = LAUNCH_BTN_ID;
    launchBtn.type = "button";
    launchBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void runYoutubeSubtitles();
    });
    document.documentElement.appendChild(launchBtn);
  }
  launchBtn.textContent = labels.launchButton;
}

async function runConfiguredJob(
  raw: RawCue[],
  cfg: SessionConfig,
  videoId: string,
): Promise<void> {
  const sourceTexts = raw.map((c) => c.text);
  const sourceLang = normalizeLang(cfg.track.languageCode);

  const cacheResult = await videoCacheLookup({
    videoId,
    sourceTrackKey: cfg.trackKey,
    sourceTrackLang: sourceLang,
    mainMode: cfg.mainMode,
    mainLang: cfg.mainLang,
    secondaryMode: cfg.secondaryMode,
    secondaryLang: cfg.secondaryLang,
    sourceCues: raw,
  });

  if (cacheResult.hit && cacheResult.cues && cacheResult.cues.length > 0) {
    ytLog("info", `cache HIT video_id=${videoId}`, {
      cues: cacheResult.cues.length,
      track: cfg.trackKey,
      mainMode: cfg.mainMode,
      mainLang: cfg.mainLang,
      secondaryMode: cfg.secondaryMode,
      secondaryLang: cfg.secondaryLang,
    });
    isRunning = false;
    hideBadge();
    await buildAndActivate(toDualCuesFromCache(cacheResult.cues), cfg);
    return;
  }

  ytLog("info", `cache MISS video_id=${videoId}`, {
    track: cfg.trackKey,
    mainMode: cfg.mainMode,
    mainLang: cfg.mainLang,
    secondaryMode: cfg.secondaryMode,
    secondaryLang: cfg.secondaryLang,
    error: cacheResult.error,
  });

  const needMainAi = cfg.mainMode === "lang";
  const needSecAi = cfg.secondaryMode === "lang";
  const totalUnits =
    sourceTexts.length * ((needMainAi ? 1 : 0) + (needSecAi ? 1 : 0) || 1);
  let progressDone = 0;
  setBadge(formatProgress(0, totalUnits), true);

  let mainTexts = sourceTexts.slice();
  if (needMainAi) {
    const mainResult = await translateAll(
      sourceTexts,
      cfg.mainLang,
      sourceLang,
      (done) => {
        progressDone = done;
        setBadge(formatProgress(progressDone, totalUnits), true);
      },
    );
    if (abortRequested) {
      isRunning = false;
      setBadge(failUserMessage("cancelled"), false);
      hideBadgeSoon();
      return;
    }
    if (
      mainResult.failedBatches > 0 &&
      mainResult.failedBatches === Math.ceil(raw.length / BATCH_SIZE)
    ) {
      const err = mainResult.lastError ?? "unknown";
      const code: YtSubsFailCode =
        err === "unauthorized" ? "translate_unauthorized" : "translate_failed";
      ytLog("error", "translate_main_all_failed", { error: err });
      isRunning = false;
      setBadge(failUserMessage(code, err), false);
      hideBadgeSoon(5000);
      return;
    }
    mainTexts = mainResult.texts.map((t, i) => t ?? sourceTexts[i]!);
  }

  let secondaryTexts = sourceTexts.map(() => "");
  if (cfg.secondaryMode === "original") {
    secondaryTexts = sourceTexts.slice();
  } else if (needSecAi) {
    const secResult = await translateAll(
      sourceTexts,
      cfg.secondaryLang,
      sourceLang,
      (done) => {
        setBadge(
          formatProgress((needMainAi ? sourceTexts.length : 0) + done, totalUnits),
          true,
        );
      },
    );
    if (abortRequested) {
      isRunning = false;
      setBadge(failUserMessage("cancelled"), false);
      hideBadgeSoon();
      return;
    }
    if (
      secResult.failedBatches > 0 &&
      secResult.failedBatches === Math.ceil(raw.length / BATCH_SIZE)
    ) {
      const err = secResult.lastError ?? "unknown";
      const code: YtSubsFailCode =
        err === "unauthorized" ? "translate_unauthorized" : "translate_failed";
      ytLog("error", "translate_secondary_all_failed", { error: err });
      isRunning = false;
      setBadge(failUserMessage(code, err), false);
      hideBadgeSoon(5000);
      return;
    }
    secondaryTexts = secResult.texts.map((t, i) => t ?? sourceTexts[i]!);
  }

  const dual = toDualCues(raw, mainTexts, secondaryTexts);
  void videoCacheUpsert({
    videoId,
    sourceTrackKey: cfg.trackKey,
    sourceTrackLang: sourceLang,
    mainMode: cfg.mainMode,
    mainLang: cfg.mainLang,
    secondaryMode: cfg.secondaryMode,
    secondaryLang: cfg.secondaryLang,
    sourceCuesHash: cacheResult.sourceCuesHash,
    sourceCues: raw,
    cues: dual.map((c) => ({
      startMs: c.startMs,
      endMs: c.endMs,
      main: c.mainText,
      secondary: c.secondaryText,
    })),
  });

  isRunning = false;
  hideBadge();
  await buildAndActivate(dual, cfg);
}

async function runPipeline(): Promise<void> {
  await refreshLabels();

  if (!isYouTubeWatchPage()) {
    ytLog("warn", "not_watch_page", { href: location.href });
    setBadge(failUserMessage("not_watch_page"), false);
    hideBadgeSoon();
    return;
  }

  const preferred = await getPreferredLangs();
  preferredStudyLang = preferred.studyLang;
  preferredNativeLang = preferred.nativeLang;
  const videoId = getVideoId();
  ytLog("info", "pipeline_start", {
    preferredStudyLang,
    preferredNativeLang,
    videoId,
    href: location.href,
  });

  if (!videoId) {
    ytLog("error", "no_video_id", { href: location.href });
    setBadge(failUserMessage("no_video_id"), false);
    hideBadgeSoon(4000);
    return;
  }

  setBadge(formatProgress(0, 1), true);
  const tracks = await discoverCaptionTracks();
  if (abortRequested) {
    setBadge(failUserMessage("cancelled"), false);
    hideBadgeSoon();
    return;
  }
  if (tracks.length === 0) {
    ytLog("error", "no_tracks", { videoId });
    setBadge(failUserMessage("no_tracks"), false);
    hideBadgeSoon(4000);
    return;
  }

  hideBadge();
  const defaultTrackIndex = pickDefaultTrackIndex(tracks, preferredStudyLang);
  const decision = await showModal({ tracks, defaultTrackIndex });
  if (!decision.confirmed) {
    ytLog("info", "modal_cancelled", {});
    return;
  }

  const track = tracks[decision.trackIndex] ?? tracks[0]!;
  const cfg: SessionConfig = {
    track,
    trackKey: trackKeyOf(track),
    mainMode: decision.mainMode,
    mainLang: decision.mainLang,
    secondaryMode: decision.secondaryMode,
    secondaryLang: decision.secondaryLang,
  };

  isRunning = true;
  abortRequested = false;
  setBadge(formatProgress(0, 1), true);
  ytLog("info", "start_job", {
    track: cfg.trackKey,
    mainMode: cfg.mainMode,
    mainLang: cfg.mainLang,
    secondaryMode: cfg.secondaryMode,
    secondaryLang: cfg.secondaryLang,
  });

  let raw: RawCue[];
  try {
    raw = await fetchCuesFromTrack(track);
  } catch (e) {
    const err = e as Error & { ytCode?: YtSubsFailCode; ytExtra?: string };
    const code = err.ytCode ?? "timedtext_fetch";
    const extra = err.ytExtra ?? (e instanceof Error ? e.message : String(e));
    ytLog("error", "timedtext_pipeline_fail", {
      code,
      extra,
      error: e instanceof Error ? e.message : String(e),
    });
    isRunning = false;
    setBadge(failUserMessage(code, extra), false);
    hideBadgeSoon(5000);
    return;
  }

  if (abortRequested) {
    isRunning = false;
    setBadge(failUserMessage("cancelled"), false);
    hideBadgeSoon();
    return;
  }
  if (raw.length === 0) {
    ytLog("error", "timedtext_empty_after_fetch", {
      lang: track.languageCode,
    });
    isRunning = false;
    setBadge(failUserMessage("timedtext_empty"), false);
    hideBadgeSoon(4000);
    return;
  }

  await runConfiguredJob(raw, cfg, videoId);
}

export async function runYoutubeSubtitles(): Promise<void> {
  if (isRunning) {
    abortRequested = true;
    setBadge(labels.cancelled, false);
    hideBadgeSoon();
    return;
  }
  if (active) {
    clearYoutubeSubtitles();
    return;
  }
  abortRequested = false;
  hideLaunchButton();
  try {
    await runPipeline();
  } catch (e) {
    ytLog("error", "pipeline_unhandled", {
      error: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack : undefined,
    });
    setBadge(
      failUserMessage("unknown", e instanceof Error ? e.message : String(e)),
      false,
    );
    hideBadgeSoon(5000);
  } finally {
    isRunning = false;
    if (!active) ensureLaunchButton();
  }
}

export function initYoutubeSubtitles(): void {
  void refreshLabels().then(() => {
    ensureLaunchButton();
  });

  document.addEventListener("yt-navigate-finish", () => {
    clearYoutubeSubtitles();
    void refreshLabels().then(() => ensureLaunchButton());
  });

  window.addEventListener("yt-navigate-finish", () => {
    clearYoutubeSubtitles();
    void refreshLabels().then(() => ensureLaunchButton());
  });

  let lastHref = location.href;
  window.setInterval(() => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    clearYoutubeSubtitles();
    void refreshLabels().then(() => ensureLaunchButton());
  }, 1200);
}
