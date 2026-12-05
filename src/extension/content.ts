import { DEFAULT_APP_ORIGIN } from "./config";
import { lf, lfPreview } from "./ext-logger";
import {
  runPageTranslate,
} from "./page-translate";
import {
  initYoutubeSubtitles,
  isYouTubeWatchPage,
  runYoutubeSubtitles,
} from "./youtube-subtitles";

/** Lets the web app (same tab) read the installed extension version from the DOM */
function publishInstalledExtensionVersion(): void {
  try {
    const v = chrome.runtime.getManifest().version;
    document.documentElement.setAttribute("data-lf-extension-version", v);
  } catch {
    /* ignore */
  }
}

publishInstalledExtensionVersion();

const CHIP_ID = "lingoflow-ext-chip";
const LEGACY_CHIP_ID = "translate-ext-chip";
/** Avoids clashing with #translate-ext-chip-style left by older extension versions */
const CHIP_STYLE_ID = "translate-ext-chip-style-v4";

function removeChip(): void {
  document.getElementById(CHIP_ID)?.remove();
  document.getElementById(LEGACY_CHIP_ID)?.remove();
}

function isEventInsideChip(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(`#${CHIP_ID}, #${LEGACY_CHIP_ID}`));
}

async function getApiOrigin(): Promise<string> {
  const { apiOrigin } = await chrome.storage.local.get("apiOrigin");
  if (typeof apiOrigin === "string" && apiOrigin.length > 0) {
    return apiOrigin.replace(/\/$/, "");
  }
  return DEFAULT_APP_ORIGIN;
}

/** Writes the session to storage using page cookies while the app is open (SW CORS/cookie issue). */
async function syncExtensionAuthFromPage(): Promise<void> {
  const configuredOrigin = await getApiOrigin();
  const isHttpPage =
    window.location.protocol === "http:" ||
    window.location.protocol === "https:";
  const candidates: string[] = [];

  if (window.location.origin === configuredOrigin) {
    candidates.push(configuredOrigin);
  } else if (isHttpPage) {
    candidates.push(window.location.origin, configuredOrigin);
  } else {
    candidates.push(configuredOrigin);
  }

  const tried = new Set<string>();
  for (const origin of candidates) {
    if (tried.has(origin)) continue;
    tried.add(origin);
    try {
      const res = await fetch(`${origin}/api/settings`, {
        credentials: "include",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        targetLanguage?: string;
        extensionUi?: Record<string, string>;
      };
      if (!data.ok) continue;

      const patch: Record<string, unknown> = {};
      if (data.authenticated === true) {
        patch.extensionAuthenticated = true;
      }
      if (data.extensionUi && typeof data.extensionUi === "object") {
        patch.extensionUi = data.extensionUi;
        patch.extensionUiLang = data.targetLanguage ?? "en";
      }
      if (origin !== configuredOrigin) {
        patch.apiOrigin = origin;
      }
      if (Object.keys(patch).length > 0) {
        await chrome.storage.local.set(patch);
      }
      return;
    } catch {
      continue;
    }
  }
}

/** Lucide `languages` — translation icon (24×24 viewBox, stroke currentColor) */
const CHIP_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>`;

/** A new selection inside the previous scope while the panel shows "translate" counts as a deep click (back stack). */
function shouldDrillDownFromChip(
  translateUi: unknown,
  selectedText: string,
): boolean {
  if (typeof translateUi !== "object" || translateUi === null) return false;
  const u = translateUi as Record<string, unknown>;
  if (u.status !== "done" || u.source !== "translate") return false;
  const scope =
    typeof u.selectionText === "string" ? u.selectionText.trim() : "";
  const t = selectedText.trim();
  if (!t || !scope) return false;
  if (t === scope) return false;
  return scope.includes(t);
}

function chipPosition(rect: DOMRect): { left: number; top: number } {
  const gap = 8;
  const btn = 36;
  const maxL = window.innerWidth - btn - gap;
  const maxT = window.innerHeight - btn - gap;

  let left = rect.right + gap;
  let top = rect.bottom + gap;

  if (left > maxL) {
    left = rect.right - btn - gap;
  }
  if (left < gap) {
    left = gap;
  }

  if (top > maxT) {
    top = rect.top - btn - gap;
  }
  if (top < gap) {
    top = gap;
  }

  return { left, top };
}

function showChip(rect: DOMRect, text: string): void {
  removeChip();

  const { left, top } = chipPosition(rect);

  const wrap = document.createElement("div");
  wrap.id = CHIP_ID;
  wrap.setAttribute("role", "presentation");
  wrap.setAttribute("data-lingoflow-chip", "icon");
  wrap.setAttribute("data-lf-version", "2");
  wrap.style.cssText = [
    "position:fixed",
    "z-index:2147483647",
    `left:${left}px`,
    `top:${top}px`,
    "transform:translate(0,0)",
    "pointer-events:auto",
    "animation:translateExtChipIn 0.18s ease-out",
  ].join(";");

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "lingoflow-ext-chip__btn";
  btn.setAttribute("aria-label", "Analyze selection");
  btn.setAttribute("title", "LingoFlow — analyze");
  btn.innerHTML = CHIP_ICON_SVG;

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeChip();
    void (async () => {
      const { translateUi } = await chrome.storage.local.get("translateUi");
      const drillDown = shouldDrillDownFromChip(translateUi, text);
      const payload = { type: "TRANSLATE" as const, text, drillDown };
      lf.info("content", "Chip: sending selection to the background", {
        metinUzunluk: text.length,
        deepClick: drillDown,
        sayfa: lfPreview(window.location.href, 120),
      });
      chrome.runtime.sendMessage(payload, (response) => {
        const err = chrome.runtime.lastError;
        if (err) {
          lf.error(
            "content",
            "Chip: could not send message (SW stopped or extension error)",
            {
              message: err.message,
            },
          );
          return;
        }
        lf.info("content", "Chip: background response received", {
          tamam: (response as { ok?: boolean })?.ok ?? null,
        });
      });
    })();
  });

  wrap.appendChild(btn);
  document.documentElement.appendChild(wrap);

  document.getElementById("translate-ext-chip-style")?.remove();
  if (!document.getElementById(CHIP_STYLE_ID)) {
    const st = document.createElement("style");
    st.id = CHIP_STYLE_ID;
    /* Always the dark panel look (independent of OS theme; side panel dark palette) */
    st.textContent = `
@keyframes translateExtChipIn{from{opacity:0;transform:translate(0,4px)}to{opacity:1;transform:translate(0,0)}}
#${CHIP_ID} .lingoflow-ext-chip__btn{
  appearance:none;margin:0;box-sizing:border-box;
  border-radius:9999px;padding:0;width:36px;height:36px;
  display:inline-flex;align-items:center;justify-content:center;
  cursor:pointer;color-scheme:dark;
  border:1px solid color-mix(in srgb,#d2bbff 38%,#2f3855);
  background:linear-gradient(180deg,color-mix(in srgb,#d2bbff 14%,#171f33) 0%,#121829 100%);
  color:#ece8ff;
  box-shadow:0 4px 18px rgba(0,0,0,.45);
}
#${CHIP_ID} .lingoflow-ext-chip__btn:hover{filter:brightness(1.06)}
#${CHIP_ID} .lingoflow-ext-chip__btn:active{filter:brightness(.96)}
#${CHIP_ID} .lingoflow-ext-chip__btn:focus-visible{
  outline:2px solid #d2bbff;outline-offset:2px;
}
`.trim();
    document.documentElement.appendChild(st);
  }
}

document.addEventListener(
  "mouseup",
  (event) => {
    if (isEventInsideChip(event.target)) {
      return;
    }
    window.setTimeout(() => {
      void (async () => {
        const sel = window.getSelection();
        const text = sel?.toString().trim() ?? "";
        if (!text || !sel || sel.rangeCount === 0) {
          removeChip();
          return;
        }
        const range = sel.getRangeAt(0);
        const rects = range.getClientRects();
        const rect =
          rects.length > 0
            ? rects[rects.length - 1]!
            : range.getBoundingClientRect();
        if (rect.width < 1 && rect.height < 1) {
          removeChip();
          return;
        }
        showChip(rect, text);
        void syncExtensionAuthFromPage();
      })();
    }, 0);
  },
  true,
);

document.addEventListener("scroll", removeChip, true);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.extensionAuthenticated) return;
  if (changes.extensionAuthenticated.newValue !== true) {
    removeChip();
  }
});

/* ---------- Photo capture mode ---------- */

const PHOTO_OVERLAY_ID = "lingoflow-photo-capture";
const PHOTO_STYLE_ID = "lingoflow-photo-capture-style-v1";

type PhotoSelectionState = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  active: boolean;
};

let photoState: PhotoSelectionState | null = null;

function ensurePhotoStyles(): void {
  if (document.getElementById(PHOTO_STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = PHOTO_STYLE_ID;
  st.textContent = `
#${PHOTO_OVERLAY_ID}{
  position:fixed;inset:0;z-index:2147483646;cursor:crosshair;
  user-select:none;-webkit-user-select:none;color-scheme:dark;
}
#${PHOTO_OVERLAY_ID} .lingoflow-photo-dim{
  position:absolute;inset:0;background:rgba(0,0,0,0.42);
  transition:clip-path 0s;
}
#${PHOTO_OVERLAY_ID} .lingoflow-photo-rect{
  position:absolute;border:2px solid #d2bbff;
  background:rgba(210,187,255,0.06);
  pointer-events:none;display:none;
}
#${PHOTO_OVERLAY_ID} .lingoflow-photo-hint{
  position:fixed;left:50%;top:24px;transform:translateX(-50%);
  font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  color:#ece8ff;background:linear-gradient(180deg,#171f33 0%,#121829 100%);
  border:1px solid color-mix(in srgb,#d2bbff 38%,#2f3855);
  border-radius:9999px;padding:8px 14px;
  box-shadow:0 6px 22px rgba(0,0,0,.55);
  pointer-events:none;letter-spacing:.01em;
}
`.trim();
  document.documentElement.appendChild(st);
}

function removePhotoOverlay(): void {
  document.getElementById(PHOTO_OVERLAY_ID)?.remove();
  photoState = null;
}

function applyDimClipPath(
  dim: HTMLDivElement,
  rect: { left: number; top: number; right: number; bottom: number } | null,
): void {
  if (!rect) {
    dim.style.clipPath = "";
    return;
  }
  const { left, top, right, bottom } = rect;
  const w = window.innerWidth;
  const h = window.innerHeight;
  /* "hole" effect: outer polygon minus inner rectangle (evenodd) */
  dim.style.clipPath = `polygon(
    0 0, ${w}px 0, ${w}px ${h}px, 0 ${h}px, 0 0,
    ${left}px ${top}px, ${left}px ${bottom}px,
    ${right}px ${bottom}px, ${right}px ${top}px,
    ${left}px ${top}px
  )`;
}

function updatePhotoSelectionRect(
  rectEl: HTMLDivElement,
  dimEl: HTMLDivElement,
): void {
  if (!photoState) return;
  const left = Math.min(photoState.startX, photoState.endX);
  const top = Math.min(photoState.startY, photoState.endY);
  const right = Math.max(photoState.startX, photoState.endX);
  const bottom = Math.max(photoState.startY, photoState.endY);
  const width = right - left;
  const height = bottom - top;
  if (width < 1 || height < 1) {
    rectEl.style.display = "none";
    applyDimClipPath(dimEl, null);
    return;
  }
  rectEl.style.display = "block";
  rectEl.style.left = `${left}px`;
  rectEl.style.top = `${top}px`;
  rectEl.style.width = `${width}px`;
  rectEl.style.height = `${height}px`;
  applyDimClipPath(dimEl, { left, top, right, bottom });
}

type CaptureCropResult =
  | { ok: true; dataUrl: string }
  | { ok: false; error: string };

async function captureAndCropSelection(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
}): Promise<CaptureCropResult> {
  const dpr = window.devicePixelRatio || 1;

  /** Let the hidden overlay paint for one frame, otherwise the dimming shows in the screenshot. */
  await new Promise<void>((r) => requestAnimationFrame(() => r()));
  await new Promise<void>((r) => requestAnimationFrame(() => r()));

  let dataUrl: string;
  try {
    const res = (await chrome.runtime.sendMessage({
      type: "CAPTURE_VISIBLE_TAB_FOR_CROP",
    })) as { ok?: boolean; dataUrl?: string; error?: string } | undefined;
    if (!res) {
      return { ok: false, error: "no_response_from_background" };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: res.error ?? "capture_failed",
      };
    }
    if (typeof res.dataUrl !== "string" || !res.dataUrl.startsWith("data:")) {
      return { ok: false, error: "empty_dataurl" };
    }
    dataUrl = res.dataUrl;
  } catch (e) {
    return {
      ok: false,
      error: `sendMessage_failed: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  let bitmap: ImageBitmap;
  try {
    /* createImageBitmap + blob avoids canvas taint and is more reliable
     * than loading a data URL into Image() in Safari/Chromium. */
    const blob = await (await fetch(dataUrl)).blob();
    bitmap = await createImageBitmap(blob);
  } catch (e) {
    return {
      ok: false,
      error: `decode_failed: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  try {
    if (!bitmap.width || !bitmap.height) {
      return { ok: false, error: "zero_sized_bitmap" };
    }
    const sx = Math.max(0, Math.round(rect.left * dpr));
    const sy = Math.max(0, Math.round(rect.top * dpr));
    const sw = Math.max(1, Math.round(rect.width * dpr));
    const sh = Math.max(1, Math.round(rect.height * dpr));
    const clampedW = Math.min(sw, bitmap.width - sx);
    const clampedH = Math.min(sh, bitmap.height - sy);
    if (clampedW < 1 || clampedH < 1) {
      return { ok: false, error: "crop_out_of_bounds" };
    }

    const canvas = document.createElement("canvas");
    canvas.width = clampedW;
    canvas.height = clampedH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { ok: false, error: "no_2d_context" };
    }
    ctx.drawImage(bitmap, sx, sy, clampedW, clampedH, 0, 0, clampedW, clampedH);

    try {
      return { ok: true, dataUrl: canvas.toDataURL("image/png") };
    } catch (e) {
      return {
        ok: false,
        error: `toDataURL_failed: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
  } finally {
    try {
      bitmap.close();
    } catch {
      /* no-op */
    }
  }
}

function startPhotoSelectMode(): void {
  if (document.getElementById(PHOTO_OVERLAY_ID)) return;
  ensurePhotoStyles();
  removeChip();

  const overlay = document.createElement("div");
  overlay.id = PHOTO_OVERLAY_ID;

  const dim = document.createElement("div");
  dim.className = "lingoflow-photo-dim";

  const rect = document.createElement("div");
  rect.className = "lingoflow-photo-rect";

  const hint = document.createElement("div");
  hint.className = "lingoflow-photo-hint";
  hint.textContent = "Drag to select an area · Esc or right-click to cancel";

  overlay.appendChild(dim);
  overlay.appendChild(rect);
  overlay.appendChild(hint);
  document.documentElement.appendChild(overlay);

  let dragging = false;

  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragging = true;
    photoState = {
      startX: e.clientX,
      startY: e.clientY,
      endX: e.clientX,
      endY: e.clientY,
      active: true,
    };
    updatePhotoSelectionRect(rect, dim);
  };

  const onMouseMove = (e: MouseEvent) => {
    if (!dragging || !photoState) return;
    e.preventDefault();
    photoState.endX = e.clientX;
    photoState.endY = e.clientY;
    updatePhotoSelectionRect(rect, dim);
  };

  const cancel = (reason: string) => {
    lf.info("content", "Foto modu iptal", { sebep: reason });
    cleanup();
    void chrome.runtime.sendMessage({ type: "EXIT_PHOTO_MODE" });
  };

  const onMouseUp = (e: MouseEvent) => {
    if (!dragging || !photoState) return;
    e.preventDefault();
    e.stopPropagation();
    dragging = false;
    photoState.endX = e.clientX;
    photoState.endY = e.clientY;
    const left = Math.min(photoState.startX, photoState.endX);
    const top = Math.min(photoState.startY, photoState.endY);
    const right = Math.max(photoState.startX, photoState.endX);
    const bottom = Math.max(photoState.startY, photoState.endY);
    const width = right - left;
    const height = bottom - top;
    if (width < 6 || height < 6) {
      photoState = null;
      rect.style.display = "none";
      applyDimClipPath(dim, null);
      return;
    }
    /* Hide the overlay before capture so the screenshot is not dimmed */
    overlay.style.display = "none";
    void (async () => {
      try {
        const cropped = await captureAndCropSelection({
          left,
          top,
          width,
          height,
        });
        cleanup();
        if (!cropped.ok) {
          lf.warn("content", "Photo mode: capture/crop failed", {
            error: cropped.error,
          });
          await chrome.runtime.sendMessage({
            type: "PHOTO_CAPTURE_ERROR",
            error: cropped.error,
          });
          return;
        }
        lf.info("content", "Photo mode: sending cropped PNG to the SW", {
          uzunluk: cropped.dataUrl.length,
        });
        await chrome.runtime.sendMessage({
          type: "PHOTO_CAPTURE_RESULT",
          dataUrl: cropped.dataUrl,
        });
      } catch (err) {
        lf.error("content", "Photo mode: capture flow error", {
          error: err instanceof Error ? err.message : String(err),
        });
        cleanup();
        await chrome.runtime.sendMessage({
          type: "PHOTO_CAPTURE_ERROR",
          error: err instanceof Error ? err.message : "unknown",
        });
      }
    })();
  };

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    cancel("right_click");
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancel("escape");
    }
  };

  function cleanup(): void {
    overlay.removeEventListener("mousedown", onMouseDown, true);
    overlay.removeEventListener("mousemove", onMouseMove, true);
    overlay.removeEventListener("mouseup", onMouseUp, true);
    overlay.removeEventListener("contextmenu", onContextMenu, true);
    document.removeEventListener("keydown", onKeyDown, true);
    removePhotoOverlay();
  }

  overlay.addEventListener("mousedown", onMouseDown, true);
  overlay.addEventListener("mousemove", onMouseMove, true);
  overlay.addEventListener("mouseup", onMouseUp, true);
  overlay.addEventListener("contextmenu", onContextMenu, true);
  document.addEventListener("keydown", onKeyDown, true);
  lf.info("content", "Photo mode started (overlay active)", {});
}

function cancelPhotoSelectMode(): void {
  removePhotoOverlay();
}

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg?.type === "START_PHOTO_SELECT") {
    startPhotoSelectMode();
    sendResponse({ ok: true });
    return true;
  }
  if (msg?.type === "CANCEL_PHOTO_SELECT") {
    cancelPhotoSelectMode();
    sendResponse({ ok: true });
    return true;
  }
  if (msg?.type === "START_PAGE_TRANSLATE") {
    void runPageTranslate().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "START_YOUTUBE_SUBTITLES") {
    void runYoutubeSubtitles().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (
    msg?.type === "PAGE_TRANSLATE_FETCH" &&
    Array.isArray(msg.sentences)
  ) {
    void (async () => {
      const origin = await getApiOrigin();
      if (window.location.origin !== origin) {
        sendResponse({ ok: false, error: "wrong_origin" });
        return;
      }
      try {
        const res = await fetch(`${origin}/api/translate-page`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            sentences: msg.sentences,
            ...(typeof msg.targetLang === "string" && msg.targetLang.trim()
              ? { targetLang: msg.targetLang.trim() }
              : {}),
            ...(typeof msg.sourceLang === "string" && msg.sourceLang.trim()
              ? { sourceLang: msg.sourceLang.trim() }
              : {}),
            ...(typeof msg.pageUrl === "string" && msg.pageUrl.trim()
              ? { pageUrl: msg.pageUrl.trim() }
              : {}),
          }),
        });
        const json = (await res.json()) as unknown;
        sendResponse({ ok: true, status: res.status, json });
      } catch (e) {
        sendResponse({
          ok: false,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    })();
    return true;
  }
  if (msg?.type === "TRANSLATE_PHOTO_FETCH" && typeof msg.image === "string") {
    void (async () => {
      const origin = await getApiOrigin();
      if (window.location.origin !== origin) {
        sendResponse({ ok: false, error: "wrong_origin" });
        return;
      }
      try {
        const res = await fetch(`${origin}/api/translate-photo`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, application/x-ndjson",
          },
          credentials: "include",
          body: JSON.stringify({ image: msg.image }),
        });
        const ct = (res.headers.get("content-type") ?? "").toLowerCase();
        if (ct.includes("ndjson")) {
          const ndjsonText = await res.text();
          sendResponse({ ok: true, status: res.status, ndjsonText });
        } else {
          const json = (await res.json()) as unknown;
          sendResponse({ ok: true, status: res.status, json });
        }
      } catch (e) {
        sendResponse({
          ok: false,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    })();
    return true;
  }
  if (msg?.type === "REQUEST_SELECTION") {
    const text = window.getSelection()?.toString().trim() ?? "";
    sendResponse({ text: text || null });
    return true;
  }
  if (msg?.type === "REQUEST_AUTH_SYNC") {
    void syncExtensionAuthFromPage().then(() => {
      void chrome.storage.local.get("extensionAuthenticated").then((d) => {
        sendResponse({
          ok: true,
          authenticated: d.extensionAuthenticated === true,
        });
      });
    });
    return true;
  }
  if (msg?.type === "TRANSLATE_FETCH" && typeof msg.text === "string") {
    void (async () => {
      const origin = await getApiOrigin();
      if (window.location.origin !== origin) {
        lf.warn("content", "Bridge translation: origin mismatch", {
          beklenen: origin,
          sayfa: window.location.origin,
        });
        sendResponse({ ok: false, error: "wrong_origin" });
        return;
      }
      lf.info("content", "Bridge translation: request (page cookies)", {
        origin,
        metinUzunluk: msg.text.length,
      });
      try {
        const res = await fetch(`${origin}/api/translate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, application/x-ndjson",
          },
          credentials: "include",
          body: JSON.stringify({
            text: msg.text,
            refresh: msg.refresh === true,
            ...(typeof msg.parentSentence === "string" &&
            msg.parentSentence.trim().length > 0
              ? { parentSentence: msg.parentSentence.trim() }
              : {}),
          }),
        });
        const ct = (res.headers.get("content-type") ?? "").toLowerCase();
        lf.info("content", "Bridge translation: response", {
          httpDurum: res.status,
        });
        if (ct.includes("ndjson")) {
          const ndjsonText = await res.text();
          sendResponse({ ok: true, status: res.status, ndjsonText });
        } else {
          const json = (await res.json()) as unknown;
          sendResponse({ ok: true, status: res.status, json });
        }
      } catch (e) {
        lf.error("content", "Bridge translation: network or parse error", {
          error: e instanceof Error ? e.message : String(e),
        });
        sendResponse({
          ok: false,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    })();
    return true;
  }
  return undefined;
});

void syncExtensionAuthFromPage();

if (isYouTubeWatchPage() || location.hostname.includes("youtube.com")) {
  initYoutubeSubtitles();
}

export {};
