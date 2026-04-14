import {
  DEFAULT_EXTENSION_UI,
  mergeExtensionUi,
  type ExtensionUiLabels,
} from "../lib/extension-ui";
import { DEFAULT_APP_ORIGIN } from "./config";

type LearnerAnalysisJson = {
  inputType: "word" | "sentence" | "multiple";
  original: string;
  targetLanguage: string;
  sourceLanguage: string;
  sourceLanguageName: string;
  targetLanguageName: string;
  analysis: {
    meaning: string;
    grammar: string;
    synonyms: string[];
    collocations: string[];
    antonyms: string[];
    breakdown: {
      parts: {
        label: string;
        span: string;
        segmentTranslation: string;
        gloss: string;
      }[];
    };
    variation: string;
  };
  translation: string;
  /** Kaynak dilde telaffuz (IPA vb.); yalnızca kelime modunda dolu olmalı */
  sourcePronunciation: string;
  examples: { source: string; target: string }[];
};

type TranslateUi =
  | { status: "idle" }
  | { status: "logged_out" }
  | { status: "loading"; sourceText: string }
  | { status: "done"; result: LearnerAnalysisJson; fromCache?: boolean }
  | { status: "error"; message: string };

const BD_SEG_MOD = 6;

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

async function getLabelsForRender(
  state: TranslateUi | undefined,
): Promise<ExtensionUiLabels> {
  const desired =
    state?.status === "done"
      ? state.result.targetLanguage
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
    };
    if (j.ok) {
      const patch: Record<string, unknown> = {
        extensionAuthenticated: j.authenticated === true,
      };
      if (j.extensionUi && typeof j.extensionUi === "object") {
        patch.extensionUi = j.extensionUi;
        patch.extensionUiLang = j.targetLanguage ?? "en";
      }
      await chrome.storage.local.set(patch);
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

function listSection(title: string, items: string[]): string {
  if (!items.length) return "";
  const lis = items.map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  return `
    <section class="content-block">
      <h2 class="section-title">${escapeHtml(title)}</h2>
      <div class="section-body">
        <ul class="list">${lis}</ul>
      </div>
    </section>`;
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

function analysisHasContent(a: LearnerAnalysisJson["analysis"]): boolean {
  return (
    a.meaning.trim().length > 0 ||
    a.grammar.trim().length > 0 ||
    a.breakdown.parts.length > 0 ||
    a.variation.trim().length > 0 ||
    a.synonyms.length > 0 ||
    a.collocations.length > 0 ||
    a.antonyms.length > 0
  );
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

function renderDone(
  r: LearnerAnalysisJson,
  ui: ExtensionUiLabels,
  fromCache: boolean,
): string {
  const a = r.analysis;
  const badgeLabel = `${r.sourceLanguageName} → ${r.targetLanguageName}`;

  const refreshBtn = fromCache
    ? `<button type="button" class="refresh-analyze-btn" id="refresh-analyze-btn" title="${escapeAttr(ui.refreshAnalyzeTitle)}">${escapeHtml(ui.refreshAnalyze)}</button>`
    : "";

  const titleRow = `
    <div class="page-title-row">
      <h1 class="page-title">${escapeHtml(ui.pageTitle)}</h1>
      ${refreshBtn}
    </div>`;

  const pronInline = r.sourcePronunciation.trim();
  const selectionBody =
    r.inputType === "word" && pronInline.length > 0
      ? `<p class="text selection-text">${escapeHtml(r.original)} <span class="selection-pron-inline">${escapeHtml(pronInline)}</span></p>`
      : `<p class="text selection-text">${escapeHtml(r.original)}</p>`;

  const selection = `
      <section class="content-block">
        <h2 class="section-title">${escapeHtml(ui.sectionSelection)}</h2>
        <div class="section-body">
          ${selectionBody}
        </div>
      </section>`;

  if (r.inputType === "multiple") {
    const trans =
      r.translation.trim().length > 0
        ? `
      <section class="content-block translation-lead-block">
        <h2 class="section-title">${escapeHtml(ui.sectionTranslation)}</h2>
        <div class="section-body">
          <p class="text translation-lead">${escapeHtml(r.translation.trim())}</p>
        </div>
      </section>`
        : "";

    const extraAnalysis =
      analysisHasContent(a) || r.examples.length > 0
        ? [
            paragraphSection(ui.sectionMeaning, a.meaning),
            paragraphSection(ui.sectionGrammar, a.grammar),
            breakdownSection(r.original, a.breakdown, ui),
            paragraphSection(ui.sectionVariation, a.variation),
            listSection(ui.sectionSynonyms, a.synonyms),
            listSection(ui.sectionCollocations, a.collocations),
            listSection(ui.sectionAntonyms, a.antonyms),
            examplesBlock(r.examples, ui),
          ].join("")
        : "";

    return `
    ${titleRow}
    <div class="card card-scroll">
      <span class="badge" title="${escapeAttr(ui.badgeTitle)}">${escapeHtml(badgeLabel)}</span>
      ${selection}
      ${trans}
      ${extraAnalysis}
    </div>`;
  }

  if (r.inputType === "word") {
    const transSmall =
      r.translation.trim().length > 0
        ? paragraphSection(ui.quickGlossTitle, r.translation, "text muted")
        : "";

    return `
    ${titleRow}
    <div class="card card-scroll">
      <span class="badge" title="${escapeAttr(ui.badgeTitle)}">${escapeHtml(badgeLabel)}</span>
      ${selection}
      ${transSmall}
      ${paragraphSection(ui.sectionMeaning, a.meaning)}
      ${paragraphSection(ui.sectionGrammar, a.grammar)}
      ${listSection(ui.sectionSynonyms, a.synonyms)}
      ${listSection(ui.sectionAntonyms, a.antonyms)}
      ${listSection(ui.sectionCollocations, a.collocations)}
      ${examplesBlock(r.examples, ui)}
    </div>`;
  }

  const trans =
    r.translation.trim().length > 0
      ? paragraphSection(
          ui.sectionTranslation,
          r.translation.trim(),
          "text text-primary",
        )
      : "";

  return `
    ${titleRow}
    <div class="card card-scroll">
      <span class="badge" title="${escapeAttr(ui.badgeTitle)}">${escapeHtml(badgeLabel)}</span>
      ${selection}
      ${trans}
      ${breakdownSection(r.original, a.breakdown, ui)}
      ${paragraphSection(ui.sectionVariation, a.variation)}
      ${examplesBlock(r.examples, ui)}
    </div>`;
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

function paint(state: TranslateUi | undefined, ui: ExtensionUiLabels): void {
  document.title = ui.pageTitle;

  if (bdTipEl) {
    bdTipEl.hidden = true;
    bdActiveSeg = null;
  }

  if (state?.status === "logged_out") {
    root.innerHTML = `
      <h1 class="page-title">${escapeHtml(ui.pageTitle)}</h1>
      <div class="card">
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
    root.innerHTML = `
      <h1 class="page-title">${escapeHtml(ui.pageTitle)}</h1>
      <div class="card">
        <div class="card-inner">
          <p class="muted center">${escapeHtml(ui.idleHintBefore)}<strong>${escapeHtml(ui.idleHintStrong)}</strong>${escapeHtml(ui.idleHintMiddle)}<kbd class="kbd">Alt+Shift+T</kbd>${escapeHtml(ui.idleHintAfterKbd)}</p>
        </div>
      </div>`;
    return;
  }

  if (state.status === "loading") {
    root.innerHTML = `
      <h1 class="page-title">${escapeHtml(ui.pageTitle)}</h1>
      <div class="card">
        <div class="card-inner">
          <h2 class="section-title">${escapeHtml(ui.sectionSelection)}</h2>
          <div class="section-body">
            <p class="text muted">${escapeHtml(state.sourceText.slice(0, 500))}${state.sourceText.length > 500 ? "…" : ""}</p>
          </div>
          <div class="spinner" aria-hidden="true"></div>
          <p class="muted center loading-status">${escapeHtml(ui.loadingStatus)}</p>
        </div>
      </div>`;
    return;
  }

  if (state.status === "error") {
    root.innerHTML = `
      <h1 class="page-title">${escapeHtml(ui.pageTitle)}</h1>
      <div class="card">
        <div class="card-inner">
          <p class="err">${escapeHtml(state.message)}</p>
        </div>
      </div>`;
    return;
  }

  root.innerHTML = renderDone(state.result, ui, state.fromCache === true);
  wireBreakdownSpans(root);
  wireRefreshAnalyzeButton(root, state.result.original);
}

function render(state: TranslateUi | undefined): void {
  void getLabelsForRender(state).then(async (ui) => {
    const auth = await chrome.storage.local.get(["extensionAuthenticated"]);
    if (auth.extensionAuthenticated !== true) {
      paint({ status: "logged_out" }, ui);
      return;
    }
    paint(state, ui);
  });
}

void chrome.storage.local.get("translateUi").then((data) => {
  const ui = data.translateUi as TranslateUi | undefined;
  render(ui);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.translateUi || changes.extensionAuthenticated) {
    void chrome.storage.local.get("translateUi").then((data) => {
      render(data.translateUi as TranslateUi | undefined);
    });
  }
});

export {};
