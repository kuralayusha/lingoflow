import {
  DEFAULT_EXTENSION_UI,
  type ExtensionUiLabels,
} from "../lib/extension-ui";
import { LANGUAGE_OPTIONS } from "../lib/languages";
import { DEFAULT_APP_ORIGIN } from "./config";
import {
  renderResultMetaRow,
  renderTranslateEnvelopeHtml,
  ttsSpeakButtonHtml,
  wireTranslateEnvelopeInteractions,
} from "./render-translate-html";
import { resetTtsPlayback, wireTtsButtons } from "./tts-playback";
import {
  libraryLearnerToSuccessEnvelope,
  metaBadgeFromEnvelope,
  metaBadgeFromLearner,
  normalizeTranslateUiFromStorage,
  type LearnerAnalysisJson,
  type TranslateSuccessEnvelope,
  type TranslateUiState,
} from "./translate-envelope";

const BD_SEG_MOD = 6;

/** `lf-main-slide-enter-*` ile sidepanel.css — geri boyamayı bu süre erteleriz */
const MAIN_DRILL_SLIDE_MS = 320;

/** Panel chrome: section titles, tooltips, language names in dropdowns, history dates — always English. */
const EXTENSION_PANEL_LOCALE = "en";

let deferredNavBackPaintTimer: ReturnType<typeof setTimeout> | null = null;
/** Drill geri finalize (transition fallback); paint() girişinde iptal edilmez — ara storage ile takılı kalmayı önler */
let deferredNavBackCleanupTimer: ReturnType<typeof setTimeout> | null = null;
/** Geçiş bitişinde finalize — yeni geri navigasyon veya tam cancel ile geçersiz kılınır */
let navBackDrillFinalizeSession = 0;

function cancelDeferredNavBackSlideDelay(): void {
  if (deferredNavBackPaintTimer !== null) {
    clearTimeout(deferredNavBackPaintTimer);
    deferredNavBackPaintTimer = null;
  }
}

function cancelDeferredNavBackDrillCleanupTimer(): void {
  if (deferredNavBackCleanupTimer !== null) {
    clearTimeout(deferredNavBackCleanupTimer);
    deferredNavBackCleanupTimer = null;
  }
}

/** Eski tek sütun slide gecikmesi + drill finalize’i birlikte keser (yeni geri basışı vb.) */
function cancelDeferredNavBackPaint(): void {
  cancelDeferredNavBackSlideDelay();
  cancelDeferredNavBackDrillCleanupTimer();
  navBackDrillFinalizeSession += 1;
}

function finalizeNavBackDrillToSinglePane(): void {
  void chrome.storage.local.remove("extensionTranslateNavBackOutgoing").then(() =>
    chrome.storage.local.get("translateUi").then((data) => {
      render(data.translateUi);
    }),
  );
}

/**
 * Kapatma animasyonu bitince (transitionend veya fallback) outbound snapshot silinir ve tek düzlem boyanır.
 * Böylece sağ panel DOM’da kalmaz ve pointer-events kilidi kalkar.
 */
function scheduleNavBackDrillFinalizeAfterClose(scope: HTMLElement): void {
  const sessionAtSchedule = navBackDrillFinalizeSession;
  const el = scope.querySelector("[data-main-drill-nav-back]");
  if (!(el instanceof HTMLElement)) {
    finalizeNavBackDrillToSinglePane();
    return;
  }

  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    finalizeNavBackDrillToSinglePane();
    return;
  }

  cancelDeferredNavBackDrillCleanupTimer();

  let done = false;
  const finish = (): void => {
    if (sessionAtSchedule !== navBackDrillFinalizeSession) return;
    if (done) return;
    done = true;
    el.removeEventListener("transitionend", onEnd);
    if (deferredNavBackCleanupTimer !== null) {
      clearTimeout(deferredNavBackCleanupTimer);
      deferredNavBackCleanupTimer = null;
    }
    finalizeNavBackDrillToSinglePane();
  };

  const onEnd = (e: TransitionEvent): void => {
    if (e.target !== el || e.propertyName !== "transform") return;
    finish();
  };

  el.addEventListener("transitionend", onEnd);
  deferredNavBackCleanupTimer = setTimeout(finish, MAIN_DRILL_SLIDE_MS + 120);

  closeMainDrillNavBackAnimated(scope);
}

function badgeLabelFromDoneState(state: TranslateUiState): string {
  if (state.status !== "done") return "—";
  return state.source === "library"
    ? metaBadgeFromLearner(state.result)
    : metaBadgeFromEnvelope(state.envelope);
}

/** Geri beklerken üstteki içerik henüz boyanmadan mevcut analizi sağa kaydırır */
function attachNavBackExitAnimation(): void {
  const main = root.querySelector(".panel-plane--main");
  if (!(main instanceof HTMLElement)) return;
  const slideRoot = main.querySelector(".main-slide-root");
  if (slideRoot instanceof HTMLElement) {
    slideRoot.classList.add("extension-nav-back-exit");
    return;
  }
  const first = main.firstElementChild;
  if (first instanceof HTMLElement) {
    first.classList.add("extension-nav-back-exit");
  }
}

/** Lucide history — translate meta ile aynı (boş/idle çubukta) */
const HISTORY_OPEN_ICON_SVG = `<svg class="history-open-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`;

/** Lucide camera — foto modu (history butonunun solunda) */
const PHOTO_MODE_ICON_SVG = `<svg class="photo-mode-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`;

/** Lucide x — foto modu kapatma butonu */
const PHOTO_MODE_CLOSE_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

/** Lucide `languages` — çeviri / çözümleme görünümüne dön (içerik çipiyle aynı sembol) */
const HISTORY_BACK_ICON_SVG = `<svg class="history-back-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>`;

/** Lucide `settings` — uzantı ayarları */
const EXTENSION_SETTINGS_ICON_SVG = `<svg class="extension-settings-open-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`;

/** Geri — history listesine */
const EXTENSION_SETTINGS_BACK_ICON_SVG = `<svg class="extension-settings-back-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`;

type ExtensionLibrarySubView = "list" | "settings";

/** openLibrarySettingsPanel: ilk boyamada --settings sınıfını atlama (sonra RAF ile eklenir) */
let deferLibrarySettingsSlideClassOnce = false;

type ExtensionLibraryRecentState = {
  items: Array<{
    id: string;
    kind: string;
    term: string;
    gloss: string;
    sourceLang: string;
    targetLang: string;
    createdAt: string;
  }>;
  loading?: boolean;
  errorMessage?: string;
  fetchedAt?: number;
};

/** Background history senkronunda doldurulur — ayarlar paneli ilk boyamada titremesin */
type ExtensionSettingsPanelCache = {
  authenticated: boolean;
  displayName: string;
  sourceLanguage: string | null;
  targetLanguage: string;
  autoAddToLibrary: boolean;
  fetchedAt: number;
};

/** Forms / morfoloji mapper dilini API rozetindeki hedef yerine ayarlardaki öğrenen dilinden al */
function morphologyUiTargetLangFromSettings(
  settings: ExtensionSettingsPanelCache | undefined,
  envelope: TranslateSuccessEnvelope,
): string {
  if (settings?.authenticated === true) {
    const t = String(settings.targetLanguage ?? "").trim();
    if (t.length > 0) return normalizeTargetLangCode(t);
  }
  return normalizeTargetLangCode(envelope.targetLang);
}

function normalizeTargetLangCode(code: string): string {
  let t = code.trim() || "en";
  if (!LANGUAGE_OPTIONS.some((o) => o.code === t)) t = "en";
  return t;
}

function languageSourceOptionsHtml(
  uiLocale: string,
  ui: ExtensionUiLabels,
  selectedCode: string | null,
): string {
  const optAutoSel = selectedCode == null || selectedCode === "" ? " selected" : "";
  const parts = [
    `<option value=""${optAutoSel}>${escapeHtml(ui.extensionSettingsSourceAuto)}</option>`,
  ];
  for (const { code } of LANGUAGE_OPTIONS) {
    const label = languageLabelDisplay(code, uiLocale);
    const sel = selectedCode != null && selectedCode !== "" && selectedCode === code ? " selected" : "";
    parts.push(`<option value="${escapeAttr(code)}"${sel}>${escapeHtml(label)}</option>`);
  }
  return parts.join("");
}

function languageTargetOptionsHtml(uiLocale: string, selectedCode: string): string {
  const t = normalizeTargetLangCode(selectedCode);
  return LANGUAGE_OPTIONS.map(({ code }) => {
    const label = languageLabelDisplay(code, uiLocale);
    const sel = t === code ? " selected" : "";
    return `<option value="${escapeAttr(code)}"${sel}>${escapeHtml(label)}</option>`;
  }).join("");
}

function settingsCacheMatchesPayload(
  cache: ExtensionSettingsPanelCache | undefined,
  display: string,
  sourceLanguage: string | null,
  targetLanguage: string,
  autoAddToLibrary: boolean,
): boolean {
  if (!cache?.authenticated) return false;
  return (
    cache.displayName === display &&
    cache.sourceLanguage === sourceLanguage &&
    normalizeTargetLangCode(cache.targetLanguage) === normalizeTargetLangCode(targetLanguage) &&
    cache.autoAddToLibrary === autoAddToLibrary
  );
}

function panelCacheFromSettingsGet(j: {
  name?: string;
  email?: string;
  sourceLanguage?: string | null;
  targetLanguage?: string;
  autoAddToLibrary?: boolean;
}): ExtensionSettingsPanelCache {
  const display =
    (j.name && String(j.name).trim()) ||
    (j.email && String(j.email).trim()) ||
    "—";
  const srcRaw = j.sourceLanguage;
  const sourceLanguage =
    srcRaw == null || String(srcRaw).trim() === ""
      ? null
      : String(srcRaw).trim();
  return {
    authenticated: true,
    displayName: display,
    sourceLanguage,
    targetLanguage: normalizeTargetLangCode((j.targetLanguage ?? "en").trim() || "en"),
    autoAddToLibrary: j.autoAddToLibrary !== false,
    fetchedAt: Date.now(),
  };
}

function showExtensionResyncOverlay(ui: ExtensionUiLabels): void {
  document.getElementById("extension-resync-overlay")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "extension-resync-overlay";
  wrap.className = "extension-resync-overlay";
  wrap.setAttribute("role", "status");
  wrap.setAttribute("aria-live", "polite");
  wrap.innerHTML = `
    <div class="extension-resync-spinner" aria-hidden="true"></div>
    <span class="sr-only">${escapeHtml(ui.extensionSettingsResyncing)}</span>`;
  document.body.appendChild(wrap);
}

function removeExtensionResyncOverlay(): void {
  document.getElementById("extension-resync-overlay")?.remove();
}

async function mergeExtensionSettingsPanelCache(
  partial: Partial<ExtensionSettingsPanelCache>,
): Promise<void> {
  const snap = await chrome.storage.local.get("extensionSettingsPanelCache");
  const prev = snap.extensionSettingsPanelCache as ExtensionSettingsPanelCache | undefined;
  if (!prev?.authenticated) return;
  await chrome.storage.local.set({
    extensionSettingsPanelCache: {
      ...prev,
      ...partial,
      fetchedAt: Date.now(),
    },
  });
}

const panelRoot = document.getElementById("root");
if (!panelRoot) throw new Error("root missing");
const root: HTMLElement = panelRoot;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, " ");
}

function languageLabelDisplay(code: string, uiLocale: string): string {
  const trimmed = code.trim().slice(0, 16);
  if (!trimmed) return "—";
  try {
    const dn = new Intl.DisplayNames([uiLocale], { type: "language" });
    return dn.of(trimmed) ?? trimmed;
  } catch {
    try {
      return new Intl.DisplayNames(["en"], { type: "language" }).of(trimmed) ?? trimmed;
    } catch {
      return trimmed;
    }
  }
}

async function getLabelsForRender(state: unknown): Promise<ExtensionUiLabels> {
  const norm = normalizeTranslateUiFromStorage(state);
  const desired =
    norm?.status === "done"
      ? norm.source === "library"
        ? norm.result.targetLanguage
        : norm.envelope.targetLang
      : (((await chrome.storage.local.get("extensionUiLang"))
          .extensionUiLang as string | undefined) ?? "en");

  const stored = await chrome.storage.local.get([
    "extensionUi",
    "extensionUiLang",
    "apiOrigin",
  ]);

  const cacheOk =
    stored.extensionUiLang === desired &&
    stored.extensionUi &&
    typeof stored.extensionUi === "object";

  if (!cacheOk) {
    const origin =
      typeof stored.apiOrigin === "string" && stored.apiOrigin.length > 0
        ? stored.apiOrigin.replace(/\/$/, "")
        : DEFAULT_APP_ORIGIN;

    try {
      const res = await fetch(`${origin}/api/settings`, {
        credentials: "include",
      });
      const j = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        targetLanguage?: string;
        extensionUi?: unknown;
        autoAddToLibrary?: boolean;
      };
      if (j.ok) {
        const patch: Record<string, unknown> = {};
        if (j.authenticated === true) {
          patch.extensionAuthenticated = true;
        }
        if (j.extensionUi && typeof j.extensionUi === "object") {
          patch.extensionUi = j.extensionUi;
          patch.extensionUiLang = j.targetLanguage ?? "en";
        }
        if (typeof j.autoAddToLibrary === "boolean") {
          patch.extensionAutoAddToLibrary = j.autoAddToLibrary;
        }
        if (Object.keys(patch).length > 0) {
          await chrome.storage.local.set(patch);
        }
      }
    } catch {
      /* ignore */
    }
  }

  return { ...DEFAULT_EXTENSION_UI };
}

/* —— Custom breakdown tooltip —— */
let bdTipEl: HTMLDivElement | null = null;
let bdActiveSeg: HTMLElement | null = null;

function getBdTipEl(): HTMLDivElement {
  if (!bdTipEl) {
    bdTipEl = document.createElement("div");
    bdTipEl.id = "bd-custom-tip";
    bdTipEl.className = "bd-custom-tip";
    bdTipEl.hidden = true;
    bdTipEl.setAttribute("role", "tooltip");
    document.body.appendChild(bdTipEl);
  }
  return bdTipEl;
}

function fillBdTipFromDataset(seg: HTMLElement, tip: HTMLElement): void {
  const label = seg.dataset.bdLabel ?? "";
  const tr = seg.dataset.bdTr ?? "";
  const gloss = seg.dataset.bdGloss ?? "";
  tip.replaceChildren();
  if (label) {
    const row = document.createElement("div");
    row.className = "bd-custom-tip__label";
    row.textContent = label;
    tip.appendChild(row);
  }
  if (tr) {
    const row = document.createElement("div");
    row.className = "bd-custom-tip__trans";
    row.textContent = tr;
    tip.appendChild(row);
  }
  if (gloss) {
    const row = document.createElement("div");
    row.className = "bd-custom-tip__gloss";
    row.textContent = gloss;
    tip.appendChild(row);
  }
}

function positionBdTip(
  tip: HTMLElement,
  clientX: number,
  clientY: number,
): void {
  tip.style.left = "0px";
  tip.style.top = "0px";
  tip.style.visibility = "hidden";
  tip.hidden = false;

  const pad = 8;
  const ox = 10;
  const oy = 14;
  let x = clientX + ox;
  let y = clientY + oy;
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

function onBdSegPointerEnter(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement;
  bdActiveSeg = el;
  const tip = getBdTipEl();
  fillBdTipFromDataset(el, tip);
  positionBdTip(tip, e.clientX, e.clientY);
}

function onBdSegPointerLeave(): void {
  bdActiveSeg = null;
  const tip = getBdTipEl();
  tip.hidden = true;
  tip.style.visibility = "";
}

function onBdSegPointerMove(e: PointerEvent): void {
  if (bdActiveSeg !== e.currentTarget) return;
  const tip = getBdTipEl();
  if (!tip.hidden) positionBdTip(tip, e.clientX, e.clientY);
}

function wireBreakdownSpans(scope: HTMLElement): void {
  scope.querySelectorAll<HTMLElement>(".bd-seg").forEach((el) => {
    el.addEventListener("pointerenter", onBdSegPointerEnter);
    el.addEventListener("pointerleave", onBdSegPointerLeave);
    el.addEventListener("pointermove", onBdSegPointerMove);
  });
}

function paragraphSection(
  title: string,
  body: string,
  textClass = "text",
): string {
  const t = body.trim();
  if (!t) return "";
  return `
    <section class="content-block">
      <h2 class="section-title">${escapeHtml(title)}</h2>
      <div class="section-body">
        <p class="${escapeHtml(textClass)}">${escapeHtml(t)}</p>
      </div>
    </section>`;
}

function buildAnnotatedOriginalHtml(
  original: string,
  parts: {
    label: string;
    span: string;
    segmentTranslation: string;
    gloss: string;
  }[],
): string {
  if (!parts.length) return escapeHtml(original);

  let cursor = 0;
  const chunks: string[] = [];
  let segIdx = 0;

  for (const part of parts) {
    const span = part.span;
    if (!span) continue;
    const idx = original.indexOf(span, cursor);
    if (idx === -1) continue;
    if (idx > cursor) {
      chunks.push(escapeHtml(original.slice(cursor, idx)));
    }
    chunks.push(
      `<span class="bd-seg bd-seg--${segIdx % BD_SEG_MOD}" data-bd-label="${escapeAttr(part.label)}" data-bd-tr="${escapeAttr(part.segmentTranslation)}" data-bd-gloss="${escapeAttr(part.gloss)}">${escapeHtml(span)}</span>`,
    );
    segIdx += 1;
    cursor = idx + span.length;
  }

  if (segIdx === 0) {
    return escapeHtml(original);
  }
  if (cursor < original.length) {
    chunks.push(escapeHtml(original.slice(cursor)));
  }
  return chunks.join("");
}

function breakdownSection(
  original: string,
  breakdown: LearnerAnalysisJson["analysis"]["breakdown"],
  ui: ExtensionUiLabels,
): string {
  const parts = breakdown.parts;
  if (!parts.length) return "";

  const annotated = buildAnnotatedOriginalHtml(original, parts);

  return `
    <section class="content-block">
      <h2 class="section-title">${escapeHtml(ui.sectionBreakdown)}</h2>
      <p class="section-subhint muted">${escapeHtml(ui.breakdownSubhint)}</p>
      <div class="section-body">
        <p class="text breakdown-annotated">${annotated}</p>
      </div>
    </section>`;
}

function examplesBlock(
  examples: LearnerAnalysisJson["examples"],
  ui: ExtensionUiLabels,
): string {
  if (!examples.length) return "";
  const lis = examples
    .map((ex) => {
      const figurativeTag = ex.isFigurative
        ? ` <span class="example-figurative-tag">(mecaz)</span>`
        : "";
      const tgt =
        ex.target.trim().length > 0
          ? `<p class="example-note muted">${escapeHtml(ex.target)}</p>`
          : "";
      return `<li class="example-item"><p class="text">${escapeHtml(ex.source)}${figurativeTag}</p>${tgt}</li>`;
    })
    .join("");
  return `
    <section class="content-block">
      <h2 class="section-title">${escapeHtml(ui.sectionExamples)}</h2>
      <div class="section-body">
        <ul class="list list-plain">${lis}</ul>
      </div>
    </section>`;
}

/** Sparkle cluster (reference-style); purely decorative */
function translationSparklesHtml(): string {
  return `<div class="translation-sparkles" aria-hidden="true">
    <span class="translation-sparkles__star translation-sparkles__star--a">✦</span>
    <span class="translation-sparkles__star translation-sparkles__star--b">✦</span>
    <span class="translation-sparkles__star translation-sparkles__star--c">✦</span>
  </div>`;
}

/**
 * Primary translation / “kısa karşılık” card: label + emphasized value + optional description.
 */
function primaryTranslationCard(
  title: string,
  value: string,
  descriptionLine?: string,
  tts?: { lang: string; playLabel: string; stopLabel: string },
): string {
  const v = value.trim();
  if (!v) return "";
  const desc = descriptionLine?.trim();
  const ttsBtn = tts
    ? ttsSpeakButtonHtml(v, tts.lang, tts.playLabel, tts.stopLabel)
    : "";
  return `
    <section class="surface-card surface-card--translation translation-card">
      ${translationSparklesHtml()}
      <h2 class="surface-card__title translation-card__label">${escapeHtml(title)}</h2>
      <div class="translation-card__value-row">
        <p class="translation-card__value">${escapeHtml(v)}</p>
        ${ttsBtn}
      </div>
      ${desc ? `<p class="surface-card__desc translation-card__desc">${escapeHtml(desc)}</p>` : ""}
    </section>`;
}

function sectionCard(
  title: string,
  body: string,
  variant: "default" | "accent" = "default",
  tts?: { lang: string; playLabel: string; stopLabel: string },
): string {
  const t = body.trim();
  if (!t) return "";
  if (variant === "accent") {
    return primaryTranslationCard(title, t, undefined, tts);
  }
  return `
    <section class="surface-card">
      <h2 class="surface-card__title">${escapeHtml(title)}</h2>
      <p class="surface-card__text">${escapeHtml(t)}</p>
    </section>`;
}

function quickGlossMeaningCard(
  quickGlossTitle: string,
  quickGloss: string,
  grammar: string,
  meaning: string,
  tts?: { lang: string; playLabel: string; stopLabel: string },
): string {
  const gloss = quickGloss.trim();
  const grammarText = grammar.trim();
  const desc = meaning.trim();
  if (!gloss && !desc && !grammarText) return "";
  const descriptionLine =
    grammarText && desc
      ? `${grammarText}; ${desc}`
      : grammarText || desc;
  if (gloss) {
    return primaryTranslationCard(quickGlossTitle, gloss, descriptionLine, tts);
  }
  if (descriptionLine) {
    return `
    <section class="surface-card surface-card--translation translation-card translation-card--notes-only">
      ${translationSparklesHtml()}
      <p class="surface-card__desc translation-card__desc">${escapeHtml(descriptionLine)}</p>
    </section>`;
  }
  return "";
}

function listCard(title: string, items: string[]): string {
  if (!items.length) return "";
  return `
    <section class="surface-card">
      <h2 class="surface-card__title">${escapeHtml(title)}</h2>
      <ul class="surface-list">
        ${items.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}
      </ul>
    </section>`;
}

function pairedTermsCard(
  leftTitle: string,
  leftItems: string[],
  rightTitle: string,
  rightItems: string[],
): string {
  if (!leftItems.length && !rightItems.length) return "";
  const left = leftItems.length
    ? `<ul class="surface-list">${leftItems.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`
    : `<p class="surface-card__empty">—</p>`;
  const right = rightItems.length
    ? `<ul class="surface-list">${rightItems.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`
    : `<p class="surface-card__empty">—</p>`;

  return `
    <section class="surface-card">
      <table class="terms-grid" role="presentation" aria-hidden="true">
        <thead>
          <tr>
            <th>${escapeHtml(leftTitle)}</th>
            <th>${escapeHtml(rightTitle)}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${left}</td>
            <td>${right}</td>
          </tr>
        </tbody>
      </table>
    </section>`;
}

/** Selection as hero text (no card, no “selection” label); pronunciation under the word when present */
function sourceHero(r: LearnerAnalysisJson, ui: ExtensionUiLabels): string {
  const pron = r.sourcePronunciation.trim();
  const typeClass =
    r.inputType === "word"
      ? "source-hero--word"
      : r.inputType === "sentence"
        ? "source-hero--sentence"
        : "source-hero--multiple";
  const srcLang = r.sourceLanguage.trim().toLowerCase().slice(0, 8);
  const tts = ttsSpeakButtonHtml(
    r.original,
    srcLang,
    ui.ttsPlayLabel,
    ui.ttsStopLabel,
  );
  return `
    <div class="source-hero ${typeClass}">
      <div class="tts-source-row">
        <p class="source-hero__word">${escapeHtml(r.original)}</p>
        ${tts}
      </div>
      ${
        r.inputType === "word" && pron.length > 0
          ? `<p class="source-hero__pron">${escapeHtml(pron)}</p>`
          : ""
      }
    </div>`;
}

function historyKindLabel(ui: ExtensionUiLabels, kind: string): string {
  const k = kind.trim().toLowerCase();
  if (k === "paragraph") return ui.historyKindParagraph;
  if (k === "sentence") return ui.inputTypeSentence;
  if (k === "phrase") return ui.historyKindPhrase;
  if (k === "word") return ui.inputTypeWord;
  return kind;
}

function formatHistoryWhen(iso: string, uiLocale: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  try {
    return new Intl.DateTimeFormat(uiLocale, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(t));
  } catch {
    return new Intl.DateTimeFormat("en", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(t));
  }
}

async function patchExtensionVersionUi(
  scope: HTMLElement,
  ui: ExtensionUiLabels,
): Promise<void> {
  const lineEl = scope.querySelector("#ext-settings-version-line");
  const bannerEl = scope.querySelector("#ext-settings-update-banner");
  if (!(lineEl instanceof HTMLElement) || !(bannerEl instanceof HTMLElement)) {
    return;
  }

  const installed = chrome.runtime.getManifest().version;
  lineEl.textContent = ui.extensionSettingsVersionChecking;
  bannerEl.textContent = "";
  bannerEl.classList.add("extension-settings__update-banner--hidden");

  const stored = await chrome.storage.local.get("apiOrigin");
  const origin =
    typeof stored.apiOrigin === "string" && stored.apiOrigin.length > 0
      ? stored.apiOrigin.replace(/\/$/, "")
      : DEFAULT_APP_ORIGIN;

  try {
    const res = await fetch(`${origin}/api/extension/version`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientVersion: installed }),
      credentials: "include",
    });
    const j = (await res.json()) as {
      latestVersion?: string;
      outdated?: boolean;
    };
    const latest =
      typeof j.latestVersion === "string" && j.latestVersion.trim()
        ? j.latestVersion.trim()
        : installed;
    lineEl.textContent = ui.extensionSettingsVersionLine
      .replace("{installed}", installed)
      .replace("{latest}", latest);
    if (j.outdated === true) {
      bannerEl.textContent = ui.extensionSettingsUpdateAvailable;
      bannerEl.classList.remove("extension-settings__update-banner--hidden");
    }
  } catch {
    lineEl.textContent = ui.extensionSettingsVersionLine
      .replace("{installed}", installed)
      .replace("{latest}", "—");
  }
}

function renderExtensionSettingsPanel(
  ui: ExtensionUiLabels,
  uiLocale: string,
  settingsPageHref: string,
  settingsCache: ExtensionSettingsPanelCache | undefined,
): string {
  const nameText = (() => {
    if (!settingsCache) return ui.extensionSettingsLoading;
    if (!settingsCache.authenticated) return "—";
    return settingsCache.displayName || "—";
  })();
  const hintText = (() => {
    if (!settingsCache) return ui.extensionSettingsAccountHint;
    if (!settingsCache.authenticated) return ui.idleLoggedOutHint;
    return ui.extensionSettingsAccountHint;
  })();

  const srcSel =
    settingsCache?.authenticated === true ? settingsCache.sourceLanguage : null;
  const tgtSel =
    settingsCache?.authenticated === true
      ? normalizeTargetLangCode(settingsCache.targetLanguage)
      : "en";

  const sourceOpts = languageSourceOptionsHtml(uiLocale, ui, srcSel);
  const targetOpts = languageTargetOptionsHtml(uiLocale, tgtSel);

  const autoChecked =
    settingsCache?.authenticated === true && settingsCache.autoAddToLibrary !== false;
  const autoAttr = autoChecked ? " checked" : "";

  return `
    <div class="extension-settings">
      <div class="extension-settings__top">
        <h2 class="extension-settings__title">${escapeHtml(ui.extensionSettingsTitle)}</h2>
        <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="library-settings-back-btn" title="${escapeAttr(ui.extensionSettingsBackTitle)}" aria-label="${escapeAttr(ui.extensionSettingsBackTitle)}">${EXTENSION_SETTINGS_BACK_ICON_SVG}</button>
      </div>
      <div class="extension-settings__body">
        <section class="extension-settings__card">
          <p class="extension-settings__name" id="ext-settings-display-name">${escapeHtml(nameText)}</p>
          <p class="muted extension-settings__hint" id="ext-settings-account-hint">${escapeHtml(hintText)}</p>
        </section>
        <label class="extension-settings__field">
          <span class="extension-settings__label">${escapeHtml(ui.extensionSettingsSourceLabel)}</span>
          <select id="ext-settings-source" class="extension-settings__select" autocomplete="off">
            ${sourceOpts}
          </select>
        </label>
        <label class="extension-settings__field">
          <span class="extension-settings__label">${escapeHtml(ui.extensionSettingsTargetLabel)}</span>
          <select id="ext-settings-target" class="extension-settings__select" autocomplete="off">
            ${targetOpts}
          </select>
        </label>
        <label class="extension-settings__switch-row">
          <span class="extension-settings__label">${escapeHtml(ui.extensionSettingsAutoLibrary)}</span>
          <input type="checkbox" id="ext-settings-auto-library" class="extension-settings__switch"${autoAttr} />
        </label>
      </div>
      <div class="extension-settings__version-block">
        <p class="extension-settings__version-line muted" id="ext-settings-version-line"></p>
        <div class="extension-settings__update-banner extension-settings__update-banner--hidden" id="ext-settings-update-banner" role="status"></div>
      </div>
      <div class="extension-settings__footer">
        <button type="button" class="extension-settings-resync" id="ext-settings-resync" title="${escapeAttr(ui.extensionSettingsResyncTitle)}">${escapeHtml(ui.extensionSettingsResync)}</button>
        <a class="extension-settings-visit extension-settings-visit--primary" href="${escapeAttr(settingsPageHref)}" target="_blank" rel="noopener noreferrer" id="ext-settings-visit">${escapeHtml(ui.extensionSettingsVisitWeb)}</a>
      </div>
    </div>`;
}

function renderLibraryListInner(
  ui: ExtensionUiLabels,
  cache: ExtensionLibraryRecentState | undefined,
  uiLocale: string,
  libraryHref: string,
): string {
  const items = cache?.items ?? [];
  const loading = cache?.loading === true;
  const err = cache?.errorMessage;

  let listInner = "";
  if (items.length === 0 && !loading && err) {
    listInner = `<p class="muted library-panel__hint">${escapeHtml(ui.historyError)}</p>`;
  } else if (items.length === 0 && loading) {
    listInner = `<p class="muted library-panel__hint">${escapeHtml(ui.historyLoading)}</p>`;
  } else if (items.length === 0) {
    listInner = `<p class="muted library-panel__hint">${escapeHtml(ui.historyEmpty)}</p>`;
  } else {
    listInner = items
      .map((item) => {
        const gloss = (item.gloss ?? "").trim();
        const kind = (item.kind ?? "word").trim();
        const when = formatHistoryWhen(item.createdAt, uiLocale);
        return `
      <button type="button" class="library-word-card" data-history-kind="${escapeAttr(kind)}" data-history-id="${escapeAttr(item.id)}">
        <span class="library-word-card__meta">
          <span class="library-word-card__kind">${escapeHtml(historyKindLabel(ui, kind))}</span>
          <span class="library-word-card__when muted">${escapeHtml(when || "—")}</span>
        </span>
        <span class="library-word-card__lang">${escapeHtml(languageLabelDisplay(item.sourceLang, uiLocale))} → ${escapeHtml(languageLabelDisplay(item.targetLang, uiLocale))}</span>
        <span class="library-word-card__term">${escapeHtml(item.term)}</span>
        <span class="library-word-card__gloss">${escapeHtml(gloss || "—")}</span>
      </button>`;
      })
      .join("");
  }
  if (loading && items.length > 0) {
    listInner = `<p class="muted library-panel__hint library-panel__hint--top">${escapeHtml(ui.historyLoading)}</p>${listInner}`;
  }

  return `
    <div class="library-panel">
      <div class="library-panel__header">
        <h2 class="library-panel__title">${escapeHtml(ui.historyPanelTitle)}</h2>
        <div class="library-panel__header-actions">
          <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="library-settings-open-btn" title="${escapeAttr(ui.extensionSettingsOpenTitle)}" aria-label="${escapeAttr(ui.extensionSettingsOpenTitle)}">${EXTENSION_SETTINGS_ICON_SVG}</button>
          <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="history-close-btn" title="${escapeAttr(ui.historyBackTitle)}" aria-label="${escapeAttr(ui.historyBack)}">${HISTORY_BACK_ICON_SVG}</button>
        </div>
      </div>
      <div class="library-panel__list">${listInner}</div>
      <a class="library-view-all" href="${escapeAttr(libraryHref)}" target="_blank" rel="noopener noreferrer" title="${escapeAttr(ui.historyViewAllTitle)}">${escapeHtml(ui.historyViewAll)}</a>
    </div>`;
}

function renderLibraryColumn(
  ui: ExtensionUiLabels,
  cache: ExtensionLibraryRecentState | undefined,
  uiLocale: string,
  libraryHref: string,
  settingsPageHref: string,
  librarySubView: ExtensionLibrarySubView,
  settingsCache: ExtensionSettingsPanelCache | undefined,
): string {
  const listHtml = renderLibraryListInner(ui, cache, uiLocale, libraryHref);
  const settingsHtml = renderExtensionSettingsPanel(
    ui,
    uiLocale,
    settingsPageHref,
    settingsCache,
  );
  const includeSettingsSlideClass =
    librarySubView === "settings" && !deferLibrarySettingsSlideClassOnce;
  const planesClass = includeSettingsSlideClass
    ? "library-stack-planes library-stack-planes--settings"
    : "library-stack-planes";
  return `
    <div class="library-column">
      <div class="${planesClass}">
        <div class="library-stack-plane library-stack-plane--list">${listHtml}</div>
        <div class="library-stack-plane library-stack-plane--settings">${settingsHtml}</div>
      </div>
    </div>`;
}

function renderDone(
  r: LearnerAnalysisJson,
  ui: ExtensionUiLabels,
  showNavBack = false,
): string {
  const a = r.analysis;
  const badgeLabel = metaBadgeFromLearner(r);
  const tgtLang = r.targetLanguage.trim().toLowerCase().slice(0, 8);
  const ttsTarget = {
    lang: tgtLang,
    playLabel: ui.ttsPlayLabel,
    stopLabel: ui.ttsStopLabel,
  };

  const metaRow = renderResultMetaRow(ui, badgeLabel, {
    showNavBack,
  });

  if (r.inputType === "multiple") {
    return `
    ${metaRow}
    <div class="mode-grid mode-grid--multiple">
      ${sourceHero(r, ui)}
      ${sectionCard(ui.sectionTranslation, r.translation, "accent", ttsTarget)}
    </div>
    ${sectionCard(ui.sectionMeaning, a.meaning)}
    ${sectionCard(ui.sectionGrammar, a.grammar)}
    ${breakdownSection(r.original, a.breakdown, ui)}
    ${sectionCard(ui.sectionVariation, a.variation)}
    ${pairedTermsCard(ui.sectionSynonyms, a.synonyms, ui.sectionAntonyms, a.antonyms)}
    ${listCard(ui.sectionCollocations, a.collocations)}
    ${examplesBlock(r.examples, ui)}`;
  }

  if (r.inputType === "word") {
    return `
    ${metaRow}
    <div class="mode-grid mode-grid--word">
      ${sourceHero(r, ui)}
      ${quickGlossMeaningCard(ui.quickGlossTitle, r.translation, a.grammar, a.meaning, ttsTarget)}
    </div>
    ${pairedTermsCard(ui.sectionSynonyms, a.synonyms, ui.sectionAntonyms, a.antonyms)}
    ${listCard(ui.sectionCollocations, a.collocations)}
    ${examplesBlock(r.examples, ui)}`;
  }

  return `
    ${metaRow}
    <div class="mode-grid mode-grid--sentence">
      ${sourceHero(r, ui)}
      ${sectionCard(ui.sectionTranslation, r.translation.trim(), "accent", ttsTarget)}
    </div>
    ${sectionCard(ui.sectionMeaning, a.meaning)}
    ${sectionCard(ui.sectionGrammar, a.grammar)}
    ${breakdownSection(r.original, a.breakdown, ui)}
    ${paragraphSection(ui.sectionVariation, a.variation)}
    ${examplesBlock(r.examples, ui)}`;
}

/** Tamamlanmış çeviri / kütüphane sonucu için ana kolon HTML (meta satırı dahil) — drill geçişinde anlık görüntü için */
function renderDoneMainHtml(
  state: TranslateUiState,
  ui: ExtensionUiLabels,
  showNavBack: boolean,
  settingsPanelCache?: ExtensionSettingsPanelCache | undefined,
): string | null {
  if (state.status !== "done") return null;
  if (state.source === "library") {
    const env = libraryLearnerToSuccessEnvelope(state.result);
    if (env) {
      return renderTranslateEnvelopeHtml(
        env,
        state.result.original,
        undefined,
        ui,
        showNavBack,
        morphologyUiTargetLangFromSettings(settingsPanelCache, env),
      );
    }
    return renderDone(state.result, ui, showNavBack);
  }
  return renderTranslateEnvelopeHtml(
    state.envelope,
    state.selectionText,
    state.parentSentence,
    ui,
    showNavBack,
    morphologyUiTargetLangFromSettings(settingsPanelCache, state.envelope),
  );
}

function openMainDrillPlanesAnimated(scope: HTMLElement): void {
  const el = scope.querySelector("[data-main-drill-planes]");
  if (!(el instanceof HTMLElement)) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.classList.add("main-drill-planes--open");
    });
  });
}

/** Üstte tek meta satırı kullanıldığı için soldaki anlık görüntüdeki iki kopyayı kaldırır (aynı id ve çift araç çubuğu önlenir). */
function stripDuplicateMetaFromDrillPrev(scope: HTMLElement): void {
  scope.querySelectorAll(".main-drill-plane--prev .result-meta-row").forEach((el) => {
    el.remove();
  });
  scope.querySelectorAll(".main-drill-plane--prev .translate-selection-anchor").forEach((el) => {
    el.remove();
  });
}

/** Geri drill geçişi: üst meta tek — her iki düzlemdeki yinelenen şerit ve köprü anchor kaldırılır */
function stripDuplicateMetaFromDrillNavBackPlanes(scope: HTMLElement): void {
  scope.querySelectorAll(".main-drill-plane .result-meta-row").forEach((el) => {
    el.remove();
  });
  scope.querySelectorAll(".main-drill-plane .translate-selection-anchor").forEach((el) => {
    el.remove();
  });
}

/** Outbound sağ panel, inbound sol: --open ile sağ görünür; kapatınca üst çeviri alanı kayar */
function closeMainDrillNavBackAnimated(scope: HTMLElement): void {
  const el = scope.querySelector("[data-main-drill-nav-back]");
  if (!(el instanceof HTMLElement)) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.classList.remove("main-drill-planes--open");
    });
  });
}

function wireRefreshAnalyzeButton(scope: HTMLElement, original: string): void {
  const btn = scope.querySelector("#refresh-analyze-btn");
  if (!(btn instanceof HTMLButtonElement)) return;
  btn.addEventListener("click", () => {
    void chrome.runtime.sendMessage({
      type: "TRANSLATE",
      text: original,
      refresh: true,
    });
  });
}

function setPanelSurfaceAnimated(target: "translate" | "library"): void {
  const planes = root.querySelector(".panel-planes");
  if (planes instanceof HTMLElement) {
    const toLibrary = target === "library";
    requestAnimationFrame(() => {
      planes.classList.toggle("panel-planes--library", toLibrary);
    });
  }
  void chrome.storage.local.set({
    extensionPanelSurface: target,
    extensionLibrarySubView: "list",
  });
}

async function openLibrarySettingsPanel(): Promise<void> {
  await chrome.storage.local.set({
    extensionLibrarySubView: "settings",
    extensionPanelSurface: "library",
  });
  deferLibrarySettingsSlideClassOnce = true;
  try {
    const { translateUi } = await chrome.storage.local.get("translateUi");
    await renderAndAwaitPaint(translateUi);
  } finally {
    deferLibrarySettingsSlideClassOnce = false;
  }
  const stack = root.querySelector(".library-stack-planes");
  if (!(stack instanceof HTMLElement)) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      stack.classList.add("library-stack-planes--settings");
    });
  });
}

async function closeLibrarySettingsPanel(): Promise<void> {
  const stack = root.querySelector(".library-stack-planes");
  if (stack instanceof HTMLElement && stack.classList.contains("library-stack-planes--settings")) {
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      stack.classList.remove("library-stack-planes--settings");
    } else {
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = (): void => {
          if (done) return;
          done = true;
          stack.removeEventListener("transitionend", onEnd);
          window.clearTimeout(tid);
          resolve();
        };
        const onEnd = (e: TransitionEvent): void => {
          if (e.target !== stack || e.propertyName !== "transform") return;
          finish();
        };
        stack.addEventListener("transitionend", onEnd);
        const tid = window.setTimeout(finish, 450);
        stack.classList.remove("library-stack-planes--settings");
      });
    }
  }
  await chrome.storage.local.set({ extensionLibrarySubView: "list" });
}

function wireExtensionSettingsPanel(scope: HTMLElement, ui: ExtensionUiLabels): void {
  scope.querySelector("#library-settings-open-btn")?.addEventListener("click", () => {
    void openLibrarySettingsPanel();
  });
  scope.querySelector("#library-settings-back-btn")?.addEventListener("click", () => {
    void closeLibrarySettingsPanel();
  });
  scope.querySelector("#ext-settings-resync")?.addEventListener("click", () => {
    void (async () => {
      showExtensionResyncOverlay(ui);
      try {
        await chrome.runtime.sendMessage({ type: "RESYNC_EXTENSION" });
      } finally {
        removeExtensionResyncOverlay();
        const { translateUi } = await chrome.storage.local.get("translateUi");
        await renderAndAwaitPaint(translateUi);
      }
    })();
  });

  void (async () => {
    const { extensionLibrarySubView } = await chrome.storage.local.get(
      "extensionLibrarySubView",
    );
    if (extensionLibrarySubView !== "settings") return;

    const stored = await chrome.storage.local.get(["apiOrigin"]);
    const origin =
      typeof stored.apiOrigin === "string" && stored.apiOrigin.length > 0
        ? stored.apiOrigin.replace(/\/$/, "")
        : DEFAULT_APP_ORIGIN;

    const nameEl = scope.querySelector("#ext-settings-display-name");
    const hintEl = scope.querySelector("#ext-settings-account-hint");
    const sourceSel = scope.querySelector("#ext-settings-source");
    const targetSel = scope.querySelector("#ext-settings-target");
    const autoSw = scope.querySelector("#ext-settings-auto-library");
    const visit = scope.querySelector("#ext-settings-visit");

    if (visit instanceof HTMLAnchorElement) {
      visit.href = `${origin}/settings`;
    }

    async function patchJson(body: Record<string, unknown>): Promise<boolean> {
      try {
        const res = await fetch(`${origin}/api/settings`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const j = (await res.json()) as { ok?: boolean };
        return j.ok === true;
      } catch {
        return false;
      }
    }

    function restoreHint(): void {
      if (hintEl instanceof HTMLElement) {
        hintEl.textContent = ui.extensionSettingsAccountHint;
      }
    }

    try {
      const res = await fetch(`${origin}/api/settings`, { credentials: "include" });
      const j = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        name?: string;
        email?: string;
        sourceLanguage?: string | null;
        targetLanguage?: string;
        autoAddToLibrary?: boolean;
        extensionUi?: unknown;
      };
      if (!j.ok) throw new Error("bad");
      if (j.authenticated !== true) {
        if (nameEl instanceof HTMLElement) nameEl.textContent = "—";
        if (hintEl instanceof HTMLElement) hintEl.textContent = ui.idleLoggedOutHint;
        await chrome.storage.local.remove("extensionSettingsPanelCache");
        return;
      }

      const nextCache = panelCacheFromSettingsGet(j);
      const snap = await chrome.storage.local.get("extensionSettingsPanelCache");
      const prevCache = snap.extensionSettingsPanelCache as
        | ExtensionSettingsPanelCache
        | undefined;

      const uiPatch: Record<string, unknown> = {};
      if (j.extensionUi && typeof j.extensionUi === "object") {
        uiPatch.extensionUi = j.extensionUi;
        uiPatch.extensionUiLang = j.targetLanguage ?? "en";
      }
      if (typeof j.autoAddToLibrary === "boolean") {
        uiPatch.extensionAutoAddToLibrary = j.autoAddToLibrary;
      }

      const skipDom = settingsCacheMatchesPayload(
        prevCache,
        nextCache.displayName,
        nextCache.sourceLanguage,
        nextCache.targetLanguage,
        nextCache.autoAddToLibrary,
      );

      if (skipDom) {
        await chrome.storage.local.set({
          ...uiPatch,
          extensionSettingsPanelCache: nextCache,
        });
      } else {
        const display =
          (j.name && String(j.name).trim()) ||
          (j.email && String(j.email).trim()) ||
          "—";
        if (nameEl instanceof HTMLElement) nameEl.textContent = display;
        restoreHint();
        if (sourceSel instanceof HTMLSelectElement) {
          const s = j.sourceLanguage;
          sourceSel.value = s == null || String(s).trim() === "" ? "" : String(s).trim();
        }
        if (targetSel instanceof HTMLSelectElement) {
          let t = (j.targetLanguage ?? "en").trim() || "en";
          if (!LANGUAGE_OPTIONS.some((o) => o.code === t)) t = "en";
          targetSel.value = t;
        }
        if (autoSw instanceof HTMLInputElement) {
          autoSw.checked = j.autoAddToLibrary !== false;
        }
        await chrome.storage.local.set({
          ...uiPatch,
          extensionSettingsPanelCache: nextCache,
        });
      }
    } catch {
      if (hintEl instanceof HTMLElement) {
        hintEl.textContent = ui.extensionSettingsSyncError;
      }
    }

    sourceSel?.addEventListener("change", () => {
      if (!(sourceSel instanceof HTMLSelectElement)) return;
      const v = sourceSel.value.trim();
      void patchJson({ sourceLanguage: v === "" ? null : v }).then((ok) => {
        if (!ok && hintEl instanceof HTMLElement) {
          hintEl.textContent = ui.extensionSettingsSyncError;
        } else {
          restoreHint();
          if (ok) {
            void mergeExtensionSettingsPanelCache({
              sourceLanguage: v === "" ? null : v,
            });
          }
        }
      });
    });

    targetSel?.addEventListener("change", () => {
      if (!(targetSel instanceof HTMLSelectElement)) return;
      const v = targetSel.value.trim() || "en";
      void patchJson({ targetLanguage: v }).then((ok) => {
        if (!ok && hintEl instanceof HTMLElement) {
          hintEl.textContent = ui.extensionSettingsSyncError;
        } else {
          restoreHint();
          if (ok) {
            void mergeExtensionSettingsPanelCache({
              targetLanguage: normalizeTargetLangCode(v),
            });
          }
        }
      });
    });

    autoSw?.addEventListener("change", () => {
      if (!(autoSw instanceof HTMLInputElement)) return;
      void patchJson({ autoAddToLibrary: autoSw.checked }).then((ok) => {
        if (!ok && hintEl instanceof HTMLElement) {
          hintEl.textContent = ui.extensionSettingsSyncError;
        } else {
          restoreHint();
          if (ok) {
            void mergeExtensionSettingsPanelCache({
              autoAddToLibrary: autoSw.checked,
            });
          }
        }
      });
    });
  })();

  void patchExtensionVersionUi(scope, ui);
}

function wireHistoryPanel(scope: HTMLElement): void {
  scope.querySelector("#nav-back-btn")?.addEventListener("click", () => {
    void chrome.runtime.sendMessage({ type: "TRANSLATE_NAV_BACK" });
  });
  scope.querySelector("#history-open-btn")?.addEventListener("click", () => {
    setPanelSurfaceAnimated("library");
  });
  scope
    .querySelectorAll<HTMLButtonElement>("#photo-mode-btn")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.disabled = true;
        void chrome.runtime
          .sendMessage({ type: "ENTER_PHOTO_MODE" })
          .finally(() => {
            btn.disabled = false;
          });
      });
    });
  scope.querySelector("#history-close-btn")?.addEventListener("click", () => {
    setPanelSurfaceAnimated("translate");
  });
  scope
    .querySelectorAll<HTMLButtonElement>(".library-word-card[data-history-kind][data-history-id]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        void (async () => {
          const id = btn.dataset.historyId;
          const kind = btn.dataset.historyKind;
          if (!id || !kind) return;
          btn.disabled = true;
          btn.classList.add("library-word-card--busy");
          try {
            const res = (await chrome.runtime.sendMessage({
              type: "FETCH_HISTORY_ITEM",
              kind,
              id,
            })) as { ok?: boolean };
            if (!res?.ok) return;
            const { translateUi } = await chrome.storage.local.get("translateUi");
            await renderAndAwaitPaint(translateUi);
            requestAnimationFrame(() => {
              setPanelSurfaceAnimated("translate");
            });
          } finally {
            btn.disabled = false;
            btn.classList.remove("library-word-card--busy");
          }
        })();
      });
    });
}

async function paint(
  state: TranslateUiState | undefined,
  ui: ExtensionUiLabels,
): Promise<void> {
  /** Drill geri finalize zamanlayıcısı korunur; ara boyamalar geçişi koparmasın */
  cancelDeferredNavBackSlideDelay();
  resetTtsPlayback();
  document.title = ui.pageTitle;

  if (bdTipEl) {
    bdTipEl.hidden = true;
    bdActiveSeg = null;
  }

  if (state?.status === "logged_out") {
    root.className = "panel content-shell card-scroll";
    root.innerHTML = `
      <div class="card state-card">
        <div class="card-inner">
          <p class="muted center">${escapeHtml(ui.idleLoggedOutHint)}</p>
          <div class="center" style="margin-top:12px">
            <button type="button" id="auth-refresh-btn" class="refresh-auth-btn" title="${escapeAttr(ui.refreshAuthTitle)}">
              ${escapeHtml(ui.refreshAuth)}
            </button>
          </div>
        </div>
      </div>`;
    root.querySelector("#auth-refresh-btn")?.addEventListener("click", () => {
      void chrome.runtime.sendMessage({ type: "REQUEST_AUTH_REFRESH" });
    });
    return;
  }

  if (!state || state.status === "idle") {
    const extra = await chrome.storage.local.get([
      "extensionPanelSurface",
      "extensionLibraryRecent",
      "extensionLibrarySubView",
      "extensionSettingsPanelCache",
      "apiOrigin",
      "extensionUiLang",
    ]);
    const panelSurface =
      extra.extensionPanelSurface === "library" ? "library" : "translate";
    const librarySubView: ExtensionLibrarySubView =
      extra.extensionLibrarySubView === "settings" ? "settings" : "list";
    const libraryRecent = extra.extensionLibraryRecent as
      | ExtensionLibraryRecentState
      | undefined;
    const apiOrigin =
      typeof extra.apiOrigin === "string" && extra.apiOrigin.length > 0
        ? extra.apiOrigin.replace(/\/$/, "")
        : DEFAULT_APP_ORIGIN;
    const uiLocale =
      typeof extra.extensionUiLang === "string" &&
      extra.extensionUiLang.length > 0
        ? extra.extensionUiLang
        : "en";
    const settingsPanelCache = extra.extensionSettingsPanelCache as
      | ExtensionSettingsPanelCache
      | undefined;

    const libraryHtml = renderLibraryColumn(
      ui,
      libraryRecent,
      uiLocale,
      `${apiOrigin}/library`,
      `${apiOrigin}/settings`,
      librarySubView,
      settingsPanelCache,
    );

    const idleChromeRow = `
      <div class="extension-chrome-row">
        <div class="extension-chrome-actions">
          <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="photo-mode-btn" title="${escapeAttr(ui.photoModeButtonTitle)}" aria-label="${escapeAttr(ui.photoModeButtonTitle)}">${PHOTO_MODE_ICON_SVG}</button>
          <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="history-open-btn" title="${escapeAttr(ui.historyOpenTitle)}" aria-label="${escapeAttr(ui.historyOpenTitle)}">${HISTORY_OPEN_ICON_SVG}</button>
        </div>
      </div>`;

    root.className =
      "panel content-shell card-scroll panel--split panel--idle-shell";
    root.innerHTML = `
      <div class="panel-shell">
        <div class="panel-planes ${panelSurface === "library" ? "panel-planes--library" : ""}">
          <div class="panel-plane panel-plane--main">
            ${idleChromeRow}
            <div class="card state-card">
              <div class="card-inner">
                <p class="muted center">${escapeHtml(ui.idleHintBefore)}<strong>${escapeHtml(ui.idleHintStrong)}</strong>${escapeHtml(ui.idleHintMiddle)}<kbd class="kbd">Alt+Shift+T</kbd>${escapeHtml(ui.idleHintAfterKbd)}</p>
                <p class="muted center" style="margin-top:10px">${escapeHtml(ui.pageTranslateIdleHint)}</p>
              </div>
            </div>
          </div>
          <div class="panel-plane panel-plane--library">${libraryHtml}</div>
        </div>
      </div>`;
    wireHistoryPanel(root);
    wireExtensionSettingsPanel(root, ui);
    return;
  }

  if (state.status === "loading") {
    const loadingWord = state.sourceText.trim().slice(0, 80);
    const extra = await chrome.storage.local.get([
      "extensionPanelSurface",
      "extensionLibraryRecent",
      "extensionLibrarySubView",
      "extensionSettingsPanelCache",
      "apiOrigin",
      "extensionLastMetaBadgeLabel",
      "extensionTranslateNavStack",
      "extensionTranslateSkipDrillSlide",
    ]);
    const panelSurface =
      extra.extensionPanelSurface === "library" ? "library" : "translate";
    const librarySubView: ExtensionLibrarySubView =
      extra.extensionLibrarySubView === "settings" ? "settings" : "list";
    const libraryRecent = extra.extensionLibraryRecent as
      | ExtensionLibraryRecentState
      | undefined;
    const settingsPanelCache = extra.extensionSettingsPanelCache as
      | ExtensionSettingsPanelCache
      | undefined;
    const apiOrigin =
      typeof extra.apiOrigin === "string" && extra.apiOrigin.length > 0
        ? extra.apiOrigin.replace(/\/$/, "")
        : DEFAULT_APP_ORIGIN;
    const uiLocale = EXTENSION_PANEL_LOCALE;
    const rawBadge = extra.extensionLastMetaBadgeLabel;
    const badgeLabel =
      typeof rawBadge === "string" && rawBadge.trim().length > 0
        ? rawBadge.trim()
        : "—";
    const navStackRaw = extra.extensionTranslateNavStack as unknown[] | undefined;
    const navStackArr = Array.isArray(navStackRaw) ? navStackRaw : [];
    const showNavBack = navStackArr.length > 0;
    const metaRow = renderResultMetaRow(ui, badgeLabel, {
      showNavBack,
      showRefreshAnalyze: false,
    });
    const libraryHtml = renderLibraryColumn(
      ui,
      libraryRecent,
      uiLocale,
      `${apiOrigin}/library`,
      `${apiOrigin}/settings`,
      librarySubView,
      settingsPanelCache,
    );
    const loadingHero = `
      <div class="source-hero source-hero--word source-hero--loading">
        <p class="source-hero__word" aria-busy="true">${escapeHtml(loadingWord)}</p>
      </div>
      <p class="sr-only">${escapeHtml(ui.loadingStatus)}</p>`;

    const rawPrevForDrill =
      navStackArr.length > 0 ? navStackArr[navStackArr.length - 1] : undefined;
    const prevForDrill = normalizeTranslateUiFromStorage(rawPrevForDrill);
    const skipDrillForRefresh = extra.extensionTranslateSkipDrillSlide === true;
    const useDrillSlide =
      !skipDrillForRefresh &&
      panelSurface === "translate" &&
      navStackArr.length > 0 &&
      prevForDrill?.status === "done";

    const wasDrillOpen = Boolean(root.querySelector(".main-drill-planes--open"));
    const heroWordEl = useDrillSlide
      ? root.querySelector(
          ".main-drill-plane--next .source-hero--loading .source-hero__word",
        )
      : root.querySelector(".source-hero--loading .source-hero__word");
    const currentHeroText = (heroWordEl?.textContent ?? "").trim();
    const planesEl = root.querySelector(".panel-planes");
    const wantsLibraryPlane = panelSurface === "library";
    const panelClassMatches =
      planesEl !== null &&
      planesEl.classList.contains("panel-planes--library") ===
        wantsLibraryPlane;
    const drillLayoutMatches =
      useDrillSlide === Boolean(root.querySelector("[data-main-drill-planes]"));
    if (
      panelClassMatches &&
      drillLayoutMatches &&
      heroWordEl !== null &&
      currentHeroText === loadingWord
    ) {
      const libPlane = root.querySelector(".panel-plane--library");
      if (libPlane) {
        libPlane.innerHTML = libraryHtml;
        wireHistoryPanel(root);
        wireExtensionSettingsPanel(root, ui);
      }
      const bSnap = await chrome.storage.local.get("extensionLastMetaBadgeLabel");
      const rawB = bSnap.extensionLastMetaBadgeLabel;
      const nextLabel =
        typeof rawB === "string" && rawB.trim().length > 0 ? rawB.trim() : "—";
      const badgeWrap = root.querySelector(".badge.badge--lang");
      if (badgeWrap instanceof HTMLElement) {
        badgeWrap.innerHTML = `<span class="badge__icon" aria-hidden="true">✦</span>${escapeHtml(nextLabel)}`;
      }
      return;
    }

    let mainPlaneBody: string;
    if (useDrillSlide && prevForDrill.status === "done") {
      const showNavBackPrev = navStackArr.length > 1;
      const prevHtml = renderDoneMainHtml(
        prevForDrill,
        ui,
        showNavBackPrev,
        settingsPanelCache,
      );
      mainPlaneBody =
        prevHtml !== null
          ? `${metaRow}
      <div class="main-drill-planes" data-main-drill-planes="1">
        <div class="main-drill-plane main-drill-plane--prev">${prevHtml}</div>
        <div class="main-drill-plane main-drill-plane--next">
          ${loadingHero}
        </div>
      </div>`
          : `${metaRow}
          ${loadingHero}`;
    } else {
      mainPlaneBody = `${metaRow}
          ${loadingHero}`;
    }

    root.className = `panel content-shell card-scroll panel--split${showNavBack ? " panel--has-nav-back" : ""}`;
    root.innerHTML = `
      <div class="panel-shell">
        <div class="panel-planes ${panelSurface === "library" ? "panel-planes--library" : ""}">
          <div class="panel-plane panel-plane--main">
            ${mainPlaneBody}
          </div>
          <div class="panel-plane panel-plane--library">${libraryHtml}</div>
        </div>
      </div>`;
    if (root.querySelector(".main-drill-plane--prev")) {
      stripDuplicateMetaFromDrillPrev(root);
    }
    wireHistoryPanel(root);
    wireExtensionSettingsPanel(root, ui);
    if (useDrillSlide && root.querySelector("[data-main-drill-planes]")) {
      const drillEl = root.querySelector("[data-main-drill-planes]");
      if (wasDrillOpen && drillEl instanceof HTMLElement) {
        drillEl.classList.add("main-drill-planes--open");
      } else {
        openMainDrillPlanesAnimated(root);
      }
    }
    return;
  }

  if (state.status === "error") {
    const extra = await chrome.storage.local.get([
      "extensionPanelSurface",
      "extensionLibraryRecent",
      "extensionLibrarySubView",
      "extensionSettingsPanelCache",
      "apiOrigin",
      "extensionUiLang",
    ]);
    const panelSurface =
      extra.extensionPanelSurface === "library" ? "library" : "translate";
    const librarySubView: ExtensionLibrarySubView =
      extra.extensionLibrarySubView === "settings" ? "settings" : "list";
    const libraryRecent = extra.extensionLibraryRecent as
      | ExtensionLibraryRecentState
      | undefined;
    const apiOrigin =
      typeof extra.apiOrigin === "string" && extra.apiOrigin.length > 0
        ? extra.apiOrigin.replace(/\/$/, "")
        : DEFAULT_APP_ORIGIN;
    const uiLocale =
      typeof extra.extensionUiLang === "string" &&
      extra.extensionUiLang.length > 0
        ? extra.extensionUiLang
        : "en";
    const settingsPanelCache = extra.extensionSettingsPanelCache as
      | ExtensionSettingsPanelCache
      | undefined;

    const libraryHtml = renderLibraryColumn(
      ui,
      libraryRecent,
      uiLocale,
      `${apiOrigin}/library`,
      `${apiOrigin}/settings`,
      librarySubView,
      settingsPanelCache,
    );

    const errorChromeRow = `
      <div class="extension-chrome-row">
        <div class="extension-chrome-actions">
          <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="photo-mode-btn" title="${escapeAttr(ui.photoModeButtonTitle)}" aria-label="${escapeAttr(ui.photoModeButtonTitle)}">${PHOTO_MODE_ICON_SVG}</button>
          <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="history-open-btn" title="${escapeAttr(ui.historyOpenTitle)}" aria-label="${escapeAttr(ui.historyOpenTitle)}">${HISTORY_OPEN_ICON_SVG}</button>
        </div>
      </div>`;

    root.className =
      "panel content-shell card-scroll panel--split panel--idle-shell";
    root.innerHTML = `
      <div class="panel-shell">
        <div class="panel-planes ${panelSurface === "library" ? "panel-planes--library" : ""}">
          <div class="panel-plane panel-plane--main">
            ${errorChromeRow}
            <div class="card state-card">
              <div class="card-inner">
                <p class="err">${escapeHtml(state.message)}</p>
              </div>
            </div>
          </div>
          <div class="panel-plane panel-plane--library">${libraryHtml}</div>
        </div>
      </div>`;
    wireHistoryPanel(root);
    wireExtensionSettingsPanel(root, ui);
    return;
  }

  const extra = await chrome.storage.local.get([
    "extensionPanelSurface",
    "extensionLibraryRecent",
    "extensionLibrarySubView",
    "extensionSettingsPanelCache",
    "apiOrigin",
    "extensionTranslateNavStack",
    "extensionTranslateMainSlide",
    "extensionTranslateNavBackOutgoing",
  ]);
  const panelSurface =
    extra.extensionPanelSurface === "library" ? "library" : "translate";
  const librarySubView: ExtensionLibrarySubView =
    extra.extensionLibrarySubView === "settings" ? "settings" : "list";
  const libraryRecent = extra.extensionLibraryRecent as
    | ExtensionLibraryRecentState
    | undefined;
  const settingsPanelCache = extra.extensionSettingsPanelCache as
    | ExtensionSettingsPanelCache
    | undefined;
  const apiOrigin =
    typeof extra.apiOrigin === "string" && extra.apiOrigin.length > 0
      ? extra.apiOrigin.replace(/\/$/, "")
      : DEFAULT_APP_ORIGIN;
  const uiLocale = EXTENSION_PANEL_LOCALE;

  const navStack = extra.extensionTranslateNavStack as unknown[] | undefined;
  const navStackLen = navStack?.length ?? 0;
  const showNavBack = navStackLen > 0;

  const mainHtml =
    state.source === "library"
      ? (() => {
          const env = libraryLearnerToSuccessEnvelope(state.result);
          if (env) {
            return renderTranslateEnvelopeHtml(
              env,
              state.result.original,
              undefined,
              ui,
              showNavBack,
              morphologyUiTargetLangFromSettings(settingsPanelCache, env),
            );
          }
          return renderDone(state.result, ui, false);
        })()
      : renderTranslateEnvelopeHtml(
          state.envelope,
          state.selectionText,
          state.parentSentence,
          ui,
          showNavBack,
          morphologyUiTargetLangFromSettings(settingsPanelCache, state.envelope),
        );

  const mainSlideRaw =
    typeof extra.extensionTranslateMainSlide === "string"
      ? extra.extensionTranslateMainSlide.trim()
      : "";
  /** Drill yükleme sırasında zaten yatay kaydırma yapıldı; çift animasyonu önle */
  const skipForwardEnterAnim =
    mainSlideRaw === "forward" &&
    navStackLen > 0 &&
    state.source === "translate" &&
    state.status === "done";
  const outgoingForNavBack = normalizeTranslateUiFromStorage(
    extra.extensionTranslateNavBackOutgoing,
  );
  const useNavBackDrill =
    mainSlideRaw === "back" &&
    outgoingForNavBack?.status === "done" &&
    state.status === "done";
  if (extra.extensionTranslateNavBackOutgoing !== undefined && !useNavBackDrill) {
    void chrome.storage.local.remove("extensionTranslateNavBackOutgoing");
  }
  const mainSlideClass =
    state.source === "translate" && state.status === "done"
      ? skipForwardEnterAnim
        ? ""
        : mainSlideRaw === "forward"
          ? "main-slide-root--enter-forward"
          : mainSlideRaw === "back"
            ? "main-slide-root--enter-back"
            : ""
      : "";
  if (mainSlideRaw.length > 0) {
    void chrome.storage.local.remove("extensionTranslateMainSlide");
  }
  /** Çok kök düğüm (meta + mode-grid) olmasın: sarıcı yokken exit animasyonu yalnız ilk çocuğa (üst şerit) uygulanırdı. */
  let paintedNavBackDrill = false;
  let mainPlaneInner: string;
  if (useNavBackDrill) {
    const parentHtml = renderDoneMainHtml(
      state,
      ui,
      navStackLen > 0,
      settingsPanelCache,
    );
    const childHtml = renderDoneMainHtml(
      outgoingForNavBack!,
      ui,
      true,
      settingsPanelCache,
    );
    const badgeLabel = badgeLabelFromDoneState(state);
    const metaRowNavBack = renderResultMetaRow(ui, badgeLabel, {
      showNavBack: navStackLen > 0,
    });
    if (parentHtml !== null && childHtml !== null) {
      paintedNavBackDrill = true;
      mainPlaneInner = `${metaRowNavBack}
      <div class="main-drill-planes main-drill-planes--open" data-main-drill-nav-back="1">
        <div class="main-drill-plane main-drill-plane--prev">${parentHtml}</div>
        <div class="main-drill-plane main-drill-plane--next">${childHtml}</div>
      </div>`;
    } else {
      const needsMainSlideRoot =
        state.source === "translate" && state.status === "done";
      mainPlaneInner = needsMainSlideRoot
        ? `<div class="main-slide-root ${mainSlideClass}">${mainHtml}</div>`
        : mainHtml;
    }
  } else {
    const needsMainSlideRoot =
      state.source === "translate" && state.status === "done";
    mainPlaneInner = needsMainSlideRoot
      ? `<div class="main-slide-root ${mainSlideClass}">${mainHtml}</div>`
      : mainHtml;
  }

  const libraryHtml = renderLibraryColumn(
    ui,
    libraryRecent,
    uiLocale,
    `${apiOrigin}/library`,
    `${apiOrigin}/settings`,
    librarySubView,
    settingsPanelCache,
  );
  root.className = `panel content-shell card-scroll panel--split${showNavBack ? " panel--has-nav-back" : ""}`;
  root.innerHTML = `
      <div class="panel-shell">
        <div class="panel-planes ${panelSurface === "library" ? "panel-planes--library" : ""}">
          <div class="panel-plane panel-plane--main">${mainPlaneInner}</div>
          <div class="panel-plane panel-plane--library">${libraryHtml}</div>
        </div>
      </div>`;
  if (paintedNavBackDrill) {
    stripDuplicateMetaFromDrillNavBackPlanes(root);
    wireHistoryPanel(root);
    wireExtensionSettingsPanel(root, ui);
    scheduleNavBackDrillFinalizeAfterClose(root);
    return;
  }
  wireBreakdownSpans(root);
  if (state.source === "library") {
    const env = libraryLearnerToSuccessEnvelope(state.result);
    if (env) {
      wireTranslateEnvelopeInteractions(root, {
        selectionText: state.result.original,
        parentSentence: undefined,
      });
    } else {
      wireRefreshAnalyzeButton(root, state.result.original);
      wireTtsButtons(root);
    }
  } else {
    wireTranslateEnvelopeInteractions(root, {
      selectionText: state.selectionText,
      parentSentence: state.parentSentence,
    });
  }
  wireHistoryPanel(root);
  wireExtensionSettingsPanel(root, ui);
}

async function renderAndAwaitPaint(raw: unknown): Promise<void> {
  const ui = await getLabelsForRender(raw);
  const norm = normalizeTranslateUiFromStorage(raw);
  const auth = await chrome.storage.local.get(["extensionAuthenticated"]);
  const authed = auth.extensionAuthenticated === true;
  if (
    !authed &&
    (norm === undefined ||
      norm.status === "idle" ||
      norm.status === "logged_out")
  ) {
    await paint({ status: "logged_out" }, ui);
    await applyPhotoOverlay(ui);
    return;
  }
  await paint(norm, ui);
  await applyPhotoOverlay(ui);
}

const PHOTO_OVERLAY_ID = "extension-photo-overlay";

/**
 * İdempotent overlay kurucu — aynı mantıksal state'te DOM'a dokunma
 * (aksi halde her paint'te CSS animasyonları baştan çalıp "flicker" yaratıyor).
 */
async function applyPhotoOverlay(ui: ExtensionUiLabels): Promise<void> {
  const snap = await chrome.storage.local.get([
    "extensionPhotoMode",
    "extensionPhotoCapturedDataUrl",
  ]);
  const mode = snap.extensionPhotoMode;
  const dataUrl =
    typeof snap.extensionPhotoCapturedDataUrl === "string"
      ? snap.extensionPhotoCapturedDataUrl
      : "";

  const existing = document.getElementById(PHOTO_OVERLAY_ID);

  if (mode !== "prompt" && mode !== "captured") {
    existing?.remove();
    return;
  }

  const variant: "prompt" | "captured" =
    mode === "captured" && dataUrl.length > 0 ? "captured" : "prompt";
  const desiredVariant = `${variant}`;

  if (existing && existing.dataset.photoVariant === desiredVariant) {
    /* Aynı varyant → sadece içerik alanını güncelle (örn. dataUrl değişmişse) */
    if (variant === "captured") {
      const img = existing.querySelector<HTMLImageElement>(
        ".photo-mode-preview img",
      );
      if (img && img.getAttribute("src") !== dataUrl) {
        img.setAttribute("src", dataUrl);
      }
    }
    return;
  }

  const cardBody =
    variant === "captured"
      ? `
        <div class="photo-mode-preview">
          <img src="${escapeAttr(dataUrl)}" alt="Captured screenshot" />
        </div>
        <p class="photo-mode-card__hint">${escapeHtml(ui.photoModeCapturedHint)}</p>`
      : `<p class="photo-mode-card__instruction">${escapeHtml(ui.photoModeInstruction)}</p>`;

  const cardHtml = `
    <div class="photo-mode-card" role="dialog" aria-modal="true" aria-label="${escapeAttr(ui.photoModePanelTitle)}">
      <div class="photo-mode-card__header">
        <h2 class="photo-mode-card__title">${escapeHtml(ui.photoModePanelTitle)}</h2>
        <button type="button" class="photo-mode-card__close" id="photo-mode-close-btn" title="${escapeAttr(ui.photoModeCancelTitle)}" aria-label="${escapeAttr(ui.photoModeCancelTitle)}">${PHOTO_MODE_CLOSE_ICON_SVG}</button>
      </div>
      ${cardBody}
    </div>`;

  if (existing) {
    /* Farklı varyant — DOM'u tutarak sadece içeriği değiştir, overlay fade-in
     * animasyonu tekrar oynamasın. */
    existing.dataset.photoVariant = desiredVariant;
    existing.innerHTML = cardHtml;
    wirePhotoOverlayCloseBtn(existing);
    return;
  }

  const overlay = document.createElement("div");
  overlay.id = PHOTO_OVERLAY_ID;
  overlay.className = "photo-mode-overlay";
  overlay.dataset.photoVariant = desiredVariant;
  overlay.innerHTML = cardHtml;
  document.body.appendChild(overlay);
  wirePhotoOverlayCloseBtn(overlay);
}

function wirePhotoOverlayCloseBtn(scope: HTMLElement): void {
  scope
    .querySelector<HTMLButtonElement>("#photo-mode-close-btn")
    ?.addEventListener("click", () => {
      void chrome.runtime.sendMessage({ type: "EXIT_PHOTO_MODE" });
    });
}

/**
 * Side panel global Esc: foto modu overlay'i açıkken (prompt veya captured)
 * Esc tuşuna basılırsa modu kapat. Content script'teki Esc handler ancak
 * sayfada focus varken çalışabiliyor — kullanıcı kamera butonuna bastıktan
 * sonra focus genelde side panel'de kalıyor.
 */
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape") return;
    if (!document.getElementById(PHOTO_OVERLAY_ID)) return;
    e.preventDefault();
    e.stopPropagation();
    void chrome.runtime.sendMessage({ type: "EXIT_PHOTO_MODE" });
  },
  true,
);

function render(raw: unknown): void {
  void renderAndAwaitPaint(raw);
}

void chrome.runtime.sendMessage({ type: "FETCH_LIBRARY_RECENT" });

void chrome.storage.local.get("translateUi").then((data) => {
  render(data.translateUi);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;

  const slideCh = changes.extensionTranslateMainSlide;
  const slideNew =
    slideCh?.newValue === undefined
      ? undefined
      : typeof slideCh.newValue === "string"
        ? slideCh.newValue.trim()
        : String(slideCh.newValue);
  const isNavBackSlide = slideNew === "back";

  /** Geri: iki düzlem (deep dive snapshot + üst çeviri) ile kaydırma; yoksa overflow’un kestiği tek sütun exit + gecikmeli boya. */
  if (isNavBackSlide && changes.translateUi !== undefined) {
    cancelDeferredNavBackPaint();
    void chrome.storage.local
      .get(["translateUi", "extensionTranslateNavBackOutgoing"])
      .then((snap) => {
        const outgoing = normalizeTranslateUiFromStorage(snap.extensionTranslateNavBackOutgoing);
        const incoming = normalizeTranslateUiFromStorage(snap.translateUi);
        const useDual =
          outgoing?.status === "done" && incoming?.status === "done";
        if (useDual) {
          render(snap.translateUi);
          return;
        }
        attachNavBackExitAnimation();
        deferredNavBackPaintTimer = setTimeout(() => {
          deferredNavBackPaintTimer = null;
          void chrome.storage.local
            .remove("extensionTranslateMainSlide")
            .then(() =>
              chrome.storage.local.get("translateUi").then((data) => {
                render(data.translateUi);
              }),
            );
        }, MAIN_DRILL_SLIDE_MS);
      });
    return;
  }

  /** Drill geri finalize’ini geçmiş senkronu vb. iptal etmesin */
  cancelDeferredNavBackSlideDelay();

  if (
    changes.translateUi ||
    changes.extensionAuthenticated ||
    changes.extensionLibraryRecent ||
    changes.extensionTranslateNavStack ||
    changes.extensionLastMetaBadgeLabel
  ) {
    void chrome.storage.local.get("translateUi").then((data) => {
      render(data.translateUi);
    });
    return;
  }

  /** Foto modu overlay'i tek başına değiştiğinde tam re-render yerine sadece overlay'i güncelle */
  if (
    changes.extensionPhotoMode ||
    changes.extensionPhotoCapturedDataUrl
  ) {
    void chrome.storage.local.get("translateUi").then(async (data) => {
      const ui = await getLabelsForRender(data.translateUi);
      await applyPhotoOverlay(ui);
    });
  }
  /* extensionPanelSurface / extensionLibrarySubView ile paint() tetiklenmez: tam DOM
   * yeniden çizimi .panel-planes kaydırmasını ve diğer geçişleri kırar. Panel yüzeyi
   * yalnızca class toggle; ayarlar alt görünümü open/close fonksiyonlarında yeniden çizilir. */
});

export {};
