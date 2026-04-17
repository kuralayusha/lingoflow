import {
  DEFAULT_EXTENSION_UI,
  mergeExtensionUi,
  type ExtensionUiLabels,
} from "../lib/extension-ui";
import { DEFAULT_APP_ORIGIN } from "./config";
import {
  renderResultMetaRow,
  renderTranslateEnvelopeHtml,
  wireTranslateEnvelopeInteractions,
} from "./render-translate-html";
import {
  libraryLearnerToSuccessEnvelope,
  normalizeTranslateUiFromStorage,
  type LearnerAnalysisJson,
  type TranslateUiState,
} from "./translate-envelope";

const BD_SEG_MOD = 6;

/** Lucide `languages` — çeviri / çözümleme görünümüne dön (içerik çipiyle aynı sembol) */
const HISTORY_BACK_ICON_SVG = `<svg class="history-back-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>`;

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

  if (
    stored.extensionUiLang === desired &&
    stored.extensionUi &&
    typeof stored.extensionUi === "object"
  ) {
    return mergeExtensionUi(stored.extensionUi);
  }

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
      if (j.extensionUi && typeof j.extensionUi === "object") {
        return mergeExtensionUi(j.extensionUi);
      }
    }
  } catch {
    /* use defaults */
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
      const tgt =
        ex.target.trim().length > 0
          ? `<p class="example-note muted">${escapeHtml(ex.target)}</p>`
          : "";
      return `<li class="example-item"><p class="text">${escapeHtml(ex.source)}</p>${tgt}</li>`;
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
): string {
  const v = value.trim();
  if (!v) return "";
  const desc = descriptionLine?.trim();
  return `
    <section class="surface-card surface-card--translation translation-card">
      ${translationSparklesHtml()}
      <h2 class="surface-card__title translation-card__label">${escapeHtml(title)}</h2>
      <p class="translation-card__value">${escapeHtml(v)}</p>
      ${desc ? `<p class="surface-card__desc translation-card__desc">${escapeHtml(desc)}</p>` : ""}
    </section>`;
}

function sectionCard(
  title: string,
  body: string,
  variant: "default" | "accent" = "default",
): string {
  const t = body.trim();
  if (!t) return "";
  if (variant === "accent") {
    return primaryTranslationCard(title, t);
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
    return primaryTranslationCard(quickGlossTitle, gloss, descriptionLine);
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
function sourceHero(r: LearnerAnalysisJson): string {
  const pron = r.sourcePronunciation.trim();
  const typeClass =
    r.inputType === "word"
      ? "source-hero--word"
      : r.inputType === "sentence"
        ? "source-hero--sentence"
        : "source-hero--multiple";
  return `
    <div class="source-hero ${typeClass}">
      <p class="source-hero__word">${escapeHtml(r.original)}</p>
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

function renderLibraryPanel(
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
        <button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="history-close-btn" title="${escapeAttr(ui.historyBackTitle)}" aria-label="${escapeAttr(ui.historyBack)}">${HISTORY_BACK_ICON_SVG}</button>
      </div>
      <div class="library-panel__list">${listInner}</div>
      <a class="library-view-all" href="${escapeAttr(libraryHref)}" target="_blank" rel="noopener noreferrer" title="${escapeAttr(ui.historyViewAllTitle)}">${escapeHtml(ui.historyViewAll)}</a>
    </div>`;
}

function renderDone(
  r: LearnerAnalysisJson,
  ui: ExtensionUiLabels,
  fromCache: boolean,
  showNavBack = false,
): string {
  const a = r.analysis;
  const badgeLabel = `${r.sourceLanguageName} → ${r.targetLanguageName}`;

  const metaRow = renderResultMetaRow(ui, badgeLabel, fromCache, {
    showNavBack,
  });

  if (r.inputType === "multiple") {
    return `
    ${metaRow}
    <div class="mode-grid mode-grid--multiple">
      ${sourceHero(r)}
      ${sectionCard(ui.sectionTranslation, r.translation, "accent")}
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
      ${sourceHero(r)}
      ${quickGlossMeaningCard(ui.quickGlossTitle, r.translation, a.grammar, a.meaning)}
    </div>
    ${pairedTermsCard(ui.sectionSynonyms, a.synonyms, ui.sectionAntonyms, a.antonyms)}
    ${listCard(ui.sectionCollocations, a.collocations)}
    ${examplesBlock(r.examples, ui)}`;
  }

  return `
    ${metaRow}
    <div class="mode-grid mode-grid--sentence">
      ${sourceHero(r)}
      ${sectionCard(ui.sectionTranslation, r.translation.trim(), "accent")}
    </div>
    ${sectionCard(ui.sectionMeaning, a.meaning)}
    ${sectionCard(ui.sectionGrammar, a.grammar)}
    ${breakdownSection(r.original, a.breakdown, ui)}
    ${paragraphSection(ui.sectionVariation, a.variation)}
    ${examplesBlock(r.examples, ui)}`;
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
  void chrome.storage.local.set({ extensionPanelSurface: target });
}

function wireHistoryPanel(scope: HTMLElement): void {
  scope.querySelector("#nav-back-btn")?.addEventListener("click", () => {
    void chrome.runtime.sendMessage({ type: "TRANSLATE_NAV_BACK" });
  });
  scope.querySelector("#history-open-btn")?.addEventListener("click", () => {
    setPanelSurfaceAnimated("library");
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
    root.className = "panel content-shell card-scroll";
    root.innerHTML = `
      <div class="card state-card">
        <div class="card-inner">
          <p class="muted center">${escapeHtml(ui.idleHintBefore)}<strong>${escapeHtml(ui.idleHintStrong)}</strong>${escapeHtml(ui.idleHintMiddle)}<kbd class="kbd">Alt+Shift+T</kbd>${escapeHtml(ui.idleHintAfterKbd)}</p>
        </div>
      </div>`;
    return;
  }

  if (state.status === "loading") {
    const loadingWord = state.sourceText.trim().slice(0, 80);
    const extra = await chrome.storage.local.get([
      "extensionPanelSurface",
      "extensionLibraryRecent",
      "apiOrigin",
      "extensionUiLang",
      "extensionLastMetaBadgeLabel",
      "extensionTranslateNavStack",
    ]);
    const panelSurface =
      extra.extensionPanelSurface === "library" ? "library" : "translate";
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
    const rawBadge = extra.extensionLastMetaBadgeLabel;
    const badgeLabel =
      typeof rawBadge === "string" && rawBadge.trim().length > 0
        ? rawBadge.trim()
        : "—";
    const navStack = extra.extensionTranslateNavStack as
      | unknown[]
      | undefined;
    const showNavBack = (navStack?.length ?? 0) > 0;
    const metaRow = renderResultMetaRow(ui, badgeLabel, false, { showNavBack });
    const libraryHtml = renderLibraryPanel(
      ui,
      libraryRecent,
      uiLocale,
      `${apiOrigin}/library`,
    );
    const loadingHero = `
      <div class="source-hero source-hero--word source-hero--loading">
        <p class="source-hero__word" aria-busy="true">${escapeHtml(loadingWord)}</p>
      </div>
      <p class="sr-only">${escapeHtml(ui.loadingStatus)}</p>`;

    const heroWordEl = root.querySelector(
      ".source-hero--loading .source-hero__word",
    );
    const currentHeroText = (heroWordEl?.textContent ?? "").trim();
    const planesEl = root.querySelector(".panel-planes");
    const wantsLibraryPlane = panelSurface === "library";
    const panelClassMatches =
      planesEl !== null &&
      planesEl.classList.contains("panel-planes--library") ===
        wantsLibraryPlane;
    if (
      panelClassMatches &&
      heroWordEl !== null &&
      currentHeroText === loadingWord
    ) {
      const libPlane = root.querySelector(".panel-plane--library");
      if (libPlane) {
        libPlane.innerHTML = libraryHtml;
        wireHistoryPanel(root);
      }
      return;
    }

    root.className = `panel content-shell card-scroll panel--split${showNavBack ? " panel--has-nav-back" : ""}`;
    root.innerHTML = `
      <div class="panel-shell">
        <div class="panel-planes ${panelSurface === "library" ? "panel-planes--library" : ""}">
          <div class="panel-plane panel-plane--main">
            ${metaRow}
            ${loadingHero}
          </div>
          <div class="panel-plane panel-plane--library">${libraryHtml}</div>
        </div>
      </div>`;
    wireHistoryPanel(root);
    return;
  }

  if (state.status === "error") {
    root.className = "panel content-shell card-scroll";
    root.innerHTML = `
      <div class="card state-card">
        <div class="card-inner">
          <p class="err">${escapeHtml(state.message)}</p>
        </div>
      </div>`;
    return;
  }

  const extra = await chrome.storage.local.get([
    "extensionPanelSurface",
    "extensionLibraryRecent",
    "apiOrigin",
    "extensionUiLang",
    "extensionTranslateNavStack",
    "extensionTranslateMainSlide",
  ]);
  const panelSurface =
    extra.extensionPanelSurface === "library" ? "library" : "translate";
  const libraryRecent = extra.extensionLibraryRecent as
    | ExtensionLibraryRecentState
    | undefined;
  const apiOrigin =
    typeof extra.apiOrigin === "string" && extra.apiOrigin.length > 0
      ? extra.apiOrigin.replace(/\/$/, "")
      : DEFAULT_APP_ORIGIN;
  const uiLocale =
    typeof extra.extensionUiLang === "string" && extra.extensionUiLang.length > 0
      ? extra.extensionUiLang
      : "en";

  const navStack = extra.extensionTranslateNavStack as unknown[] | undefined;
  const showNavBack = (navStack?.length ?? 0) > 0;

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
              state.fromCache === true,
              showNavBack,
            );
          }
          return renderDone(state.result, ui, state.fromCache === true, false);
        })()
      : renderTranslateEnvelopeHtml(
          state.envelope,
          state.selectionText,
          state.parentSentence,
          ui,
          state.fromCache === true,
          showNavBack,
        );

  const mainSlideRaw =
    typeof extra.extensionTranslateMainSlide === "string"
      ? extra.extensionTranslateMainSlide.trim()
      : "";
  const mainSlideClass =
    state.source === "translate" && state.status === "done"
      ? mainSlideRaw === "forward"
        ? "main-slide-root--enter-forward"
        : mainSlideRaw === "back"
          ? "main-slide-root--enter-back"
          : ""
      : "";
  if (mainSlideRaw.length > 0) {
    void chrome.storage.local.remove("extensionTranslateMainSlide");
  }
  const mainPlaneInner =
    mainSlideClass.length > 0
      ? `<div class="main-slide-root ${mainSlideClass}">${mainHtml}</div>`
      : mainHtml;

  const libraryHtml = renderLibraryPanel(
    ui,
    libraryRecent,
    uiLocale,
    `${apiOrigin}/library`,
  );
  root.className = `panel content-shell card-scroll panel--split${showNavBack ? " panel--has-nav-back" : ""}`;
  root.innerHTML = `
      <div class="panel-shell">
        <div class="panel-planes ${panelSurface === "library" ? "panel-planes--library" : ""}">
          <div class="panel-plane panel-plane--main">${mainPlaneInner}</div>
          <div class="panel-plane panel-plane--library">${libraryHtml}</div>
        </div>
      </div>`;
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
    }
  } else {
    wireTranslateEnvelopeInteractions(root, {
      selectionText: state.selectionText,
      parentSentence: state.parentSentence,
    });
  }
  wireHistoryPanel(root);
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
    return;
  }
  await paint(norm, ui);
}

function render(raw: unknown): void {
  void renderAndAwaitPaint(raw);
}

void chrome.runtime.sendMessage({ type: "FETCH_LIBRARY_RECENT" });

void chrome.storage.local.get("translateUi").then((data) => {
  render(data.translateUi);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (
    changes.translateUi ||
    changes.extensionAuthenticated ||
    changes.extensionLibraryRecent ||
    changes.extensionTranslateNavStack
  ) {
    void chrome.storage.local.get("translateUi").then((data) => {
      render(data.translateUi);
    });
  }
});

export {};
