import { lf, lfPreview } from "./ext-logger";

const STYLE_ID = "lf-page-translate-style";
const BADGE_ID = "lf-page-translate-badge";
const TIP_ID = "lf-page-translate-tip";
const CONTROL_HOST_ID = "lf-page-translate-control";
const SEG_ATTR = "data-lf-page-seg";
const ORIGINAL_ATTR = "data-lf-original";
const TRANSLATION_ATTR = "data-lf-translation";

const BLOCK_SELECTOR =
  "p, h1, h2, h3, h4, h5, h6, li, td, th, figcaption, blockquote, dt, dd, caption";

const SKIP_ANCESTOR_SELECTOR = [
  "script",
  "style",
  "noscript",
  "textarea",
  "input",
  "select",
  "option",
  "code",
  "pre",
  "svg",
  "math",
  "iframe",
  "object",
  "embed",
  "[contenteditable='true']",
  "#lingoflow-ext-chip",
  "#translate-ext-chip",
  `#${BADGE_ID}`,
  `#${TIP_ID}`,
  `#${CONTROL_HOST_ID}`,
].join(",");

const BATCH_SIZE = 8;
const CONCURRENCY = 3;
const MAX_SENTENCES_PER_PAGE = 120;
const MIN_SENTENCE_LEN = 2;

type ViewMode = "translation" | "original";

type BlockPlan = {
  el: HTMLElement;
  sentences: string[];
};

type SentenceJob = {
  blockIndex: number;
  sentenceIndex: number;
  original: string;
};

type PtLabels = {
  cancel: string;
  progress: string;
  done: string;
  error: string;
  noText: string;
  cancelled: string;
  showOriginal: string;
  showTranslation: string;
  hoverTipOn: string;
  hoverTipOff: string;
  tipOriginal: string;
  tipTranslation: string;
};

const DEFAULT_PT_LABELS: PtLabels = {
  cancel: "Cancel",
  progress: "Page translate: {done}/{total}",
  done: "Page translate complete",
  error: "Page translate failed",
  noText: "No translatable text found",
  cancelled: "Page translate cancelled",
  showOriginal: "Show original",
  showTranslation: "Show translation",
  hoverTipOn: "Hover tip: on",
  hoverTipOff: "Hover tip: off",
  tipOriginal: "Original",
  tipTranslation: "Translation",
};

let abortRequested = false;
let isRunning = false;
let tipEl: HTMLDivElement | null = null;
let tipActive: HTMLElement | null = null;
let badgeEl: HTMLDivElement | null = null;
let controlHost: HTMLElement | null = null;
let viewMode: ViewMode = "translation";
let hoverTipEnabled = true;
let ptLabels: PtLabels = { ...DEFAULT_PT_LABELS };

function formatProgress(done: number, total: number): string {
  return ptLabels.progress
    .replace("{done}", String(done))
    .replace("{total}", String(total));
}

async function refreshPtLabels(): Promise<void> {
  try {
    const snap = await chrome.storage.local.get("extensionUi");
    const ui = snap.extensionUi as Record<string, string> | undefined;
    if (!ui || typeof ui !== "object") {
      ptLabels = { ...DEFAULT_PT_LABELS };
      return;
    }
    const pick = (key: string, fallback: string) =>
      typeof ui[key] === "string" && ui[key]!.trim() ? ui[key]!.trim() : fallback;
    ptLabels = {
      cancel: pick("pageTranslateCancel", DEFAULT_PT_LABELS.cancel),
      progress: pick("pageTranslateProgress", DEFAULT_PT_LABELS.progress),
      done: pick("pageTranslateDone", DEFAULT_PT_LABELS.done),
      error: pick("pageTranslateError", DEFAULT_PT_LABELS.error),
      noText: pick("pageTranslateNoText", DEFAULT_PT_LABELS.noText),
      cancelled: pick("pageTranslateCancelled", DEFAULT_PT_LABELS.cancelled),
      showOriginal: pick("pageTranslateShowOriginal", DEFAULT_PT_LABELS.showOriginal),
      showTranslation: pick(
        "pageTranslateShowTranslation",
        DEFAULT_PT_LABELS.showTranslation,
      ),
      hoverTipOn: pick("pageTranslateHoverTipOn", DEFAULT_PT_LABELS.hoverTipOn),
      hoverTipOff: pick("pageTranslateHoverTipOff", DEFAULT_PT_LABELS.hoverTipOff),
      tipOriginal: pick("pageTranslateTipOriginal", DEFAULT_PT_LABELS.tipOriginal),
      tipTranslation: pick(
        "pageTranslateTipTranslation",
        DEFAULT_PT_LABELS.tipTranslation,
      ),
    };
  } catch {
    ptLabels = { ...DEFAULT_PT_LABELS };
  }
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
#${CONTROL_HOST_ID}{
  position:fixed;z-index:2147483646;right:16px;bottom:16px;
  width:min(280px,calc(100vw - 32px));
  pointer-events:none;
}
[${SEG_ATTR}]{
  border-bottom:1.5px dotted color-mix(in srgb, #2563eb 55%, transparent);
  border-radius:2px;
  transition:background .15s ease;
}
[${SEG_ATTR}][data-lf-hover-tip="1"]{cursor:help;}
[${SEG_ATTR}][data-lf-hover-tip="1"]:hover{
  background:color-mix(in srgb, #2563eb 12%, transparent);
}
#${TIP_ID}{
  position:fixed;z-index:2147483647;max-width:min(340px,calc(100vw - 16px));
  padding:10px 12px;border-radius:10px;border:1px solid #cbd5e1;
  background:#fff;color:#0f172a;box-shadow:0 8px 24px rgba(15,23,42,.22);
  font:13px/1.45 system-ui,sans-serif;pointer-events:none;
}
#${TIP_ID} .lf-pt-tip__label{
  font-weight:700;font-size:11px;letter-spacing:.04em;text-transform:uppercase;
  color:#64748b;margin-bottom:4px;
}
#${TIP_ID} .lf-pt-tip__text{font-weight:600;color:#0f172a;white-space:pre-wrap;}
`;
  document.documentElement.appendChild(style);
}

function setBadge(text: string, showCancel: boolean): void {
  ensureStyles();
  hideControl();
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
    btn.textContent = ptLabels.cancel;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      abortRequested = true;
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
  }, ms);
}

function hideControl(): void {
  controlHost?.remove();
  controlHost = null;
}

function hideTip(): void {
  tipActive = null;
  if (!tipEl) return;
  tipEl.hidden = true;
  tipEl.style.visibility = "";
}

function syncSegmentDisplay(): void {
  const segs = document.querySelectorAll<HTMLElement>(`[${SEG_ATTR}]`);
  for (const el of segs) {
    const original = el.getAttribute(ORIGINAL_ATTR) ?? "";
    const translation = el.getAttribute(TRANSLATION_ATTR) ?? original;
    el.textContent = viewMode === "original" ? original : translation;
    if (hoverTipEnabled) {
      el.setAttribute("data-lf-hover-tip", "1");
    } else {
      el.removeAttribute("data-lf-hover-tip");
    }
  }
  if (!hoverTipEnabled) hideTip();
}

function renderControl(): void {
  ensureStyles();
  hideBadge();

  if (!controlHost) {
    controlHost = document.createElement("div");
    controlHost.id = CONTROL_HOST_ID;
    const shadow = controlHost.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
:host{all:initial;pointer-events:none;}
.panel{
  pointer-events:auto;
  display:flex;flex-direction:column;gap:8px;
  padding:12px 14px;border-radius:14px;
  background:#0f172a;color:#f8fafc;
  font:600 12px/1.35 system-ui,-apple-system,sans-serif;
  box-shadow:0 12px 32px rgba(15,23,42,.4);
  border:1px solid #1e293b;
}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.label{font-weight:600;color:#cbd5e1;font-size:11px;letter-spacing:.02em;}
.toggle{
  appearance:none;border:0;border-radius:999px;padding:6px 12px;cursor:pointer;
  background:#334155;color:#f8fafc;font:600 11px/1 system-ui,sans-serif;
  white-space:nowrap;
}
.toggle[aria-pressed="true"]{background:#2563eb;}
.toggle:focus-visible{outline:2px solid #93c5fd;outline-offset:2px;}
`;
    shadow.appendChild(style);
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.setAttribute("part", "panel");
    shadow.appendChild(panel);
    document.documentElement.appendChild(controlHost);
  }

  const shadow = controlHost.shadowRoot;
  if (!shadow) return;
  const panel = shadow.querySelector(".panel");
  if (!panel) return;
  panel.replaceChildren();

  const viewRow = document.createElement("div");
  viewRow.className = "row";
  const viewLabel = document.createElement("span");
  viewLabel.className = "label";
  viewLabel.textContent = "View";
  const viewBtn = document.createElement("button");
  viewBtn.type = "button";
  viewBtn.className = "toggle";
  viewBtn.setAttribute(
    "aria-pressed",
    viewMode === "original" ? "true" : "false",
  );
  viewBtn.textContent =
    viewMode === "translation"
      ? ptLabels.showOriginal
      : ptLabels.showTranslation;
  viewBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    viewMode = viewMode === "translation" ? "original" : "translation";
    syncSegmentDisplay();
    renderControl();
  });
  viewRow.append(viewLabel, viewBtn);

  const tipRow = document.createElement("div");
  tipRow.className = "row";
  const tipLabel = document.createElement("span");
  tipLabel.className = "label";
  tipLabel.textContent = "Hover tip";
  const tipBtn = document.createElement("button");
  tipBtn.type = "button";
  tipBtn.className = "toggle";
  tipBtn.setAttribute("aria-pressed", hoverTipEnabled ? "true" : "false");
  tipBtn.textContent = hoverTipEnabled
    ? ptLabels.hoverTipOn
    : ptLabels.hoverTipOff;
  tipBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    hoverTipEnabled = !hoverTipEnabled;
    syncSegmentDisplay();
    renderControl();
  });
  tipRow.append(tipLabel, tipBtn);

  panel.append(viewRow, tipRow);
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
  const ox = 12;
  const oy = 16;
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

function tipContentFor(el: HTMLElement): { label: string; text: string } {
  const original = el.getAttribute(ORIGINAL_ATTR) ?? "";
  const translation = el.getAttribute(TRANSLATION_ATTR) ?? original;
  if (viewMode === "translation") {
    return { label: ptLabels.tipOriginal, text: original };
  }
  return { label: ptLabels.tipTranslation, text: translation };
}

function onSegEnter(e: PointerEvent): void {
  if (!hoverTipEnabled) return;
  const el = e.currentTarget as HTMLElement;
  tipActive = el;
  const tip = getTipEl();
  tip.replaceChildren();
  const { label: labelText, text: bodyText } = tipContentFor(el);
  const label = document.createElement("div");
  label.className = "lf-pt-tip__label";
  label.textContent = labelText;
  const text = document.createElement("div");
  text.className = "lf-pt-tip__text";
  text.textContent = bodyText;
  tip.appendChild(label);
  tip.appendChild(text);
  positionTip(tip, e.clientX, e.clientY);
}

function onSegLeave(): void {
  hideTip();
}

function onSegMove(e: PointerEvent): void {
  if (!hoverTipEnabled) return;
  if (tipActive !== e.currentTarget) return;
  const tip = getTipEl();
  if (!tip.hidden) positionTip(tip, e.clientX, e.clientY);
}

function wireSeg(el: HTMLElement): void {
  el.addEventListener("pointerenter", onSegEnter);
  el.addEventListener("pointerleave", onSegLeave);
  el.addEventListener("pointermove", onSegMove);
}

function isVisible(el: Element): boolean {
  const html = el as HTMLElement;
  if (html.hidden) return false;
  const style = window.getComputedStyle(html);
  if (style.display === "none" || style.visibility === "hidden") return false;
  if (Number(style.opacity) === 0) return false;
  const rect = html.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function shouldSkip(el: Element): boolean {
  if (el.closest(SKIP_ANCESTOR_SELECTOR)) return true;
  if (el.closest("nav, [role='navigation'], [aria-hidden='true']")) return true;
  return false;
}

function collectBlockElements(): HTMLElement[] {
  const all = Array.from(
    document.body.querySelectorAll<HTMLElement>(BLOCK_SELECTOR),
  );
  return all.filter((el) => {
    if (shouldSkip(el) || !isVisible(el)) return false;
    if (el.querySelector(BLOCK_SELECTOR)) return false;
    if (el.querySelector(`[${SEG_ATTR}]`)) return false;
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text.length < MIN_SENTENCE_LEN) return false;
    return true;
  });
}

/** Simple sentence splitter — good enough for MVP page batches. */
export function splitSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const parts = normalized.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g);
  if (!parts) return [normalized];
  return parts.map((p) => p.trim()).filter((p) => p.length >= MIN_SENTENCE_LEN);
}

function translateBatch(sentences: string[]): Promise<string[] | null> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        type: "PAGE_TRANSLATE_BATCH",
        sentences,
        pageUrl: location.href,
      },
      (resp: { ok?: boolean; translations?: string[]; error?: string } | undefined) => {
        if (chrome.runtime.lastError) {
          lf.warn("content", "Page translation batch: no response from SW", {
            message: chrome.runtime.lastError.message,
          });
          resolve(null);
          return;
        }
        if (!resp?.ok || !Array.isArray(resp.translations)) {
          lf.warn("content", "Page translation batch failed", {
            error: resp?.error ?? "unknown",
          });
          resolve(null);
          return;
        }
        resolve(resp.translations);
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
  const n = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

function applyBlock(
  plan: BlockPlan,
  translations: (string | null)[],
): void {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < plan.sentences.length; i++) {
    const original = plan.sentences[i]!;
    const tr = (translations[i] ?? "").trim() || original;
    const span = document.createElement("span");
    span.setAttribute(SEG_ATTR, "1");
    span.setAttribute(ORIGINAL_ATTR, original);
    span.setAttribute(TRANSLATION_ATTR, tr);
    span.textContent = viewMode === "original" ? original : tr;
    if (hoverTipEnabled) span.setAttribute("data-lf-hover-tip", "1");
    wireSeg(span);
    frag.appendChild(span);
    if (i < plan.sentences.length - 1) {
      frag.appendChild(document.createTextNode(" "));
    }
  }
  plan.el.replaceChildren(frag);
}

function showControlsIfSegments(): void {
  if (document.querySelector(`[${SEG_ATTR}]`)) {
    viewMode = "translation";
    hoverTipEnabled = true;
    syncSegmentDisplay();
    renderControl();
  }
}

export function cancelPageTranslate(): void {
  abortRequested = true;
}

export function isPageTranslateRunning(): boolean {
  return isRunning;
}

export async function runPageTranslate(): Promise<void> {
  if (isRunning) {
    abortRequested = true;
    setBadge(ptLabels.cancelled, false);
    hideBadgeSoon();
    return;
  }

  isRunning = true;
  abortRequested = false;
  viewMode = "translation";
  hoverTipEnabled = true;
  await refreshPtLabels();
  ensureStyles();
  hideControl();
  hideTip();

  const blocks = collectBlockElements();
  const plans: BlockPlan[] = [];
  const jobs: SentenceJob[] = [];

  for (const el of blocks) {
    if (jobs.length >= MAX_SENTENCES_PER_PAGE) break;
    const original = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    let sentences = splitSentences(original);
    if (sentences.length === 0) continue;
    const remaining = MAX_SENTENCES_PER_PAGE - jobs.length;
    if (sentences.length > remaining) {
      sentences = sentences.slice(0, remaining);
    }
    const blockIndex = plans.length;
    plans.push({ el, sentences });
    for (let si = 0; si < sentences.length; si++) {
      jobs.push({
        blockIndex,
        sentenceIndex: si,
        original: sentences[si]!,
      });
    }
  }

  if (jobs.length === 0) {
    isRunning = false;
    setBadge(ptLabels.noText, false);
    hideBadgeSoon();
    return;
  }

  lf.info("content", "Page translation started", {
    sentences: jobs.length,
    blok: plans.length,
    preview: lfPreview(jobs[0]?.original ?? "", 80),
  });

  setBadge(formatProgress(0, jobs.length), true);

  const translatedByBlock: (string | null)[][] = plans.map((p) =>
    p.sentences.map(() => null),
  );

  let done = 0;
  let failedBatches = 0;

  const batches: SentenceJob[][] = [];
  for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
    batches.push(jobs.slice(i, i + BATCH_SIZE));
  }

  await mapPool(batches, CONCURRENCY, async (batch) => {
    if (abortRequested) return;
    const sentences = batch.map((j) => j.original);
    const translations = await translateBatch(sentences);
    if (abortRequested) return;

    if (!translations) {
      failedBatches += 1;
      for (const job of batch) {
        translatedByBlock[job.blockIndex]![job.sentenceIndex] = job.original;
      }
      done += batch.length;
      setBadge(formatProgress(done, jobs.length), true);
      return;
    }

    for (let i = 0; i < batch.length; i++) {
      const job = batch[i]!;
      const tr = translations[i]?.trim() || job.original;
      translatedByBlock[job.blockIndex]![job.sentenceIndex] = tr;
    }
    done += batch.length;
    setBadge(formatProgress(done, jobs.length), true);
  });

  if (!abortRequested) {
    for (let bi = 0; bi < plans.length; bi++) {
      applyBlock(plans[bi]!, translatedByBlock[bi]!);
    }
  }

  if (abortRequested) {
    /** Apply whatever finished before cancel. */
    for (let bi = 0; bi < plans.length; bi++) {
      const row = translatedByBlock[bi]!;
      if (row.some((t) => t !== null)) {
        applyBlock(
          plans[bi]!,
          row.map((t, i) => t ?? plans[bi]!.sentences[i]!),
        );
      }
    }
    isRunning = false;
    if (document.querySelector(`[${SEG_ATTR}]`)) {
      showControlsIfSegments();
    } else {
      setBadge(ptLabels.cancelled, false);
      hideBadgeSoon();
    }
    abortRequested = false;
    return;
  }

  const status =
    failedBatches > 0 && failedBatches === batches.length ? "error" : "done";
  const message =
    status === "error"
      ? ptLabels.error
      : failedBatches > 0
        ? `Done with ${failedBatches} failed batch(es)`
        : ptLabels.done;
  isRunning = false;
  abortRequested = false;

  if (status === "done" || document.querySelector(`[${SEG_ATTR}]`)) {
    showControlsIfSegments();
  } else {
    setBadge(message, false);
    hideBadgeSoon(4000);
  }
}
