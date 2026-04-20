import { DEFAULT_APP_ORIGIN } from "./config";
import { lf, lfPreview } from "./ext-logger";

/** Web uygulaması (aynı sekmede) yüklü uzantı sürümünü DOM üzerinden okuyabilsin */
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
/** Eski uzantı sürümlerinin bıraktığı #translate-ext-chip-style ile çakışmayı önler */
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

/** Aynı sekmede app açıkken çerezlerle oturumu storage’a yazar (service worker CORS/cookie sorunu için). */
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

/** Lucide `languages` — çeviri / dil ikonu (24×24 viewBox, stroke currentColor) */
const CHIP_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>`;

/** Önceki panel analizi “translate” ve yeni seçim önceki kapsamın içindeyse derin tıklama sayılır (geri yığını). */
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
      lf.info("content", "Chip: seçim arka plana iletiliyor", {
        metinUzunluk: text.length,
        derinTıklama: drillDown,
        sayfa: lfPreview(window.location.href, 120),
      });
      chrome.runtime.sendMessage(payload, (response) => {
        const err = chrome.runtime.lastError;
        if (err) {
          lf.error("content", "Chip: mesaj gönderilemedi (SW kapalı veya uzantı hatası)", {
            mesaj: err.message,
          });
          return;
        }
        lf.info("content", "Chip: arka plan yanıtı alındı", {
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
    /* Her zaman koyu panel görünümü (OS light/dark fark etmez; sidepanel dark paleti) */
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

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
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
        lf.warn("content", "Köprü çeviri: origin eşleşmedi", {
          beklenen: origin,
          sayfa: window.location.origin,
        });
        sendResponse({ ok: false, error: "wrong_origin" });
        return;
      }
      lf.info("content", "Köprü çeviri: istek (sayfa çerezleri)", {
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
            ...(typeof msg.parentSentence === "string" && msg.parentSentence.trim().length > 0
              ? { parentSentence: msg.parentSentence.trim() }
              : {}),
          }),
        });
        const ct = (res.headers.get("content-type") ?? "").toLowerCase();
        lf.info("content", "Köprü çeviri: yanıt", {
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
        lf.error("content", "Köprü çeviri: ağ veya ayrıştırma hatası", {
          hata: e instanceof Error ? e.message : String(e),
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

export {};
