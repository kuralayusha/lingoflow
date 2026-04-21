import type { ExtensionUiLabels } from "../lib/extension-ui";
import { resolveUniversalInflectionGrammarDisplay } from "../lib/morphology-form-display-i18n";

import {
  metaBadgeFromEnvelope,
  type TranslateSuccessEnvelope,
  type TranslateUiState,
} from "./translate-envelope";

const BD_SEG_MOD = 6;

/** Aynı kelime yer imi: yeni tıklama önceki fetch’i iptal eder */
const bookmarkToggleAbortByWordAnalysisId = new Map<string, AbortController>();

function cloneTranslateUiForRollback(prev: TranslateUiState): TranslateUiState {
  return typeof structuredClone === "function"
    ? structuredClone(prev)
    : (JSON.parse(JSON.stringify(prev)) as TranslateUiState);
}

async function patchTranslateWordEnvelope(
  partial: Partial<TranslateSuccessEnvelope>,
): Promise<void> {
  const snap = await chrome.storage.local.get("translateUi");
  const cur = snap.translateUi as TranslateUiState | undefined;
  if (
    cur?.status !== "done" ||
    cur.source !== "translate" ||
    cur.envelope.kind !== "word"
  ) {
    return;
  }
  await chrome.storage.local.set({
    translateUi: {
      ...cur,
      envelope: { ...cur.envelope, ...partial },
    },
  });
}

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

/** UD coarse POS → küçük sözlük kısaltması (kahraman satırı). */
const UD_POS_TO_ABBREV: Record<string, string> = {
  NOUN: "n.",
  VERB: "v.",
  ADJ: "adj.",
  ADV: "adv.",
  PRON: "pron.",
  DET: "det.",
  ADP: "prep.",
  AUX: "aux.",
  CONJ: "conj.",
  SCONJ: "subconj.",
  PART: "part.",
  PUNCT: "punct.",
  SYM: "sym.",
  X: "?",
};

function udPosToAbbrev(posRaw: string): string {
  const u = posRaw.trim().toUpperCase();
  if (!u) return "?";
  return UD_POS_TO_ABBREV[u] ?? "?";
}

/** Seçili kelimenin yanında: (n.) veya (n., die) — POS kısaltması + isteğe bağlı artikel (eski sözlük gövdesi). */
function buildWordHeroGrammarHintHtml(posRaw: string, articleTrimmed: string): string {
  const abbr = udPosToAbbrev(posRaw);
  const inner =
    articleTrimmed.trim().length > 0
      ? `${abbr}, ${articleTrimmed.trim()}`
      : abbr;
  return `<span class="source-hero__gram-hint muted small"> (${escapeHtml(inner)})</span>`;
}

/** Tipolojiye göre kahraman satırı: fusional → artikel/cinsiyet; agglutinative → yalnız POS; isolating → ton. */
function buildWordHeroGrammarHintUniversal(
  posRaw: string,
  typologyTag: string,
  opts: {
    article: string;
    gender: string;
    toneMark: string;
    toneDesc: string;
  },
): string {
  const abbr = udPosToAbbrev(posRaw);
  const tag = typologyTag.trim().toUpperCase();

  const wrap = (inner: string) =>
    inner.trim().length > 0
      ? `<span class="source-hero__gram-hint muted small"> (${escapeHtml(inner)})</span>`
      : "";

  const fusionalSecond = (): string => {
    const a = opts.article.trim();
    if (a.length > 0) return a;
    const g = opts.gender.trim().toUpperCase();
    if (g === "MASCULINE") return "m.";
    if (g === "FEMININE") return "f.";
    if (g === "NEUTER") return "n.";
    return "";
  };

  const toneLine = (): string => opts.toneDesc.trim() || opts.toneMark.trim();

  if (tag === "AGGLUTINATIVE" || tag === "INTROFLEXIVE") {
    return wrap(abbr);
  }

  if (tag === "ISOLATING") {
    const tone = toneLine();
    const inner = tone.length > 0 ? `${abbr}, ${tone}` : abbr;
    return wrap(inner);
  }

  if (tag === "FUSIONAL") {
    const sec = fusionalSecond();
    const inner = sec.length > 0 ? `${abbr}, ${sec}` : abbr;
    return wrap(inner);
  }

  /** Boş / bilinmeyen typology: artikel veya cinsiyet; yoksa ton (Çince cache’inde etiket eksikse) */
  const sec = fusionalSecond();
  const tone = toneLine();
  const second = sec.length > 0 ? sec : tone;
  const inner = second.length > 0 ? `${abbr}, ${second}` : abbr;
  return wrap(inner);
}

/** Sözlük çekimleri: hedef `glossInTarget` + kaynak dilde `grammarNoteSource` (parantez). */
function formatDictionaryInflectionTargetHtml(
  glossInTarget: string,
  grammarNoteSource: string,
): string {
  const g = glossInTarget.trim();
  if (!g) return "";
  let n = grammarNoteSource.trim();
  if (n.startsWith("(") && n.endsWith(")")) {
    n = n.slice(1, -1).trim();
  }
  if (!n) return escapeHtml(g);
  return `${escapeHtml(g)} <span class="lf-inflection__gram">(${escapeHtml(n)})</span>`;
}

function buildWordSenseAlternativesHtml(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return "";

  type Row = { pos: string; glosses: string[] };
  const merged: Row[] = [];

  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const x = item as Record<string, unknown>;
    const pos = String(x.pos ?? "").trim().toUpperCase();
    let glosses: string[] = [];
    if (Array.isArray(x.glossesInTarget)) {
      glosses = x.glossesInTarget
        .filter((g): g is string => typeof g === "string")
        .map((g) => g.trim())
        .filter((g) => g.length > 0);
    } else if (typeof x.translation === "string" && x.translation.trim().length > 0) {
      glosses = [x.translation.trim()];
    }
    if (!pos || glosses.length === 0) continue;

    const prev = merged[merged.length - 1];
    if (prev && prev.pos === pos) {
      prev.glosses.push(...glosses);
    } else {
      merged.push({ pos, glosses: [...glosses] });
    }
  }

  const blocks = merged.map((row) => {
    const glossLine = row.glosses.map((g) => escapeHtml(g)).join(" - ");
    return `
      <div class="translation-card__sense-section">
        <p class="translation-card__sense-pos muted small">${escapeHtml(row.pos)}</p>
        <p class="translation-card__sense-gloss">${glossLine}</p>
      </div>`;
  });
  if (!blocks.length) return "";
  return `<div class="translation-card__senses">${blocks.join("")}</div>`;
}

function primaryTranslationCard(
  title: string,
  value: string,
  descriptionLine?: string,
  descriptionExtraClass?: string,
  senseSectionsBlock?: string,
): string {
  const v = value.trim();
  if (!v) return "";
  const desc = descriptionLine?.trim();
  const descClass = ["surface-card__desc", "translation-card__desc", descriptionExtraClass?.trim() ?? ""]
    .filter(Boolean)
    .join(" ");
  const senses = senseSectionsBlock?.trim() ?? "";
  return `
    <section class="surface-card surface-card--translation translation-card">
      <div class="translation-sparkles" aria-hidden="true">
        <span class="translation-sparkles__star translation-sparkles__star--a">✦</span>
        <span class="translation-sparkles__star translation-sparkles__star--b">✦</span>
        <span class="translation-sparkles__star translation-sparkles__star--c">✦</span>
      </div>
      <h2 class="surface-card__title translation-card__label">${escapeHtml(title)}</h2>
      <p class="translation-card__value">${escapeHtml(v)}</p>
      ${desc ? `<p class="${escapeAttr(descClass)}">${escapeHtml(desc)}</p>` : ""}
      ${senses}
    </section>`;
}

function sectionCard(title: string, body: string): string {
  const t = body.trim();
  if (!t) return "";
  return `
    <section class="surface-card">
      <h2 class="surface-card__title">${escapeHtml(title)}</h2>
      <p class="surface-card__text">${escapeHtml(t)}</p>
    </section>`;
}

function warningBox(text: string): string {
  const t = text.trim();
  if (!t) return "";
  return `<div class="lf-warning-box" role="status">${escapeHtml(t)}</div>`;
}

type BuildUdAnnotatedOpts = {
  pickable?: boolean;
  pickTitle?: string;
};

function buildUdAnnotatedHtml(
  original: string,
  parts: {
    udType: string;
    originalSpan: string;
    segmentTranslations: string[];
    gloss: string;
    isEmphasis?: boolean;
    roleLabel?: string;
  }[],
  opts?: BuildUdAnnotatedOpts,
): string {
  const pickable = opts?.pickable === true;
  const pickTitle = (opts?.pickTitle ?? "").trim();
  const pickAttrs =
    pickable && pickTitle.length > 0
      ? ` role="button" tabindex="0" title="${escapeAttr(pickTitle)}"`
      : pickable
        ? ` role="button" tabindex="0"`
        : "";
  const pickClass = pickable ? " bd-seg--pickable" : "";

  if (!parts.length) return escapeHtml(original);
  let cursor = 0;
  const chunks: string[] = [];
  let segIdx = 0;
  for (const part of parts) {
    const span = part.originalSpan;
    if (!span) continue;
    const idx = original.indexOf(span, cursor);
    if (idx === -1) continue;
    if (idx > cursor) {
      chunks.push(escapeHtml(original.slice(cursor, idx)));
    }
    const label = (part.roleLabel?.trim() || part.udType).trim();
    const tr = (part.segmentTranslations[0] ?? "").trim();
    const gloss = part.gloss.trim();
    const emph = part.isEmphasis ? " bd-seg--emphasis" : "";
    chunks.push(
      `<span class="bd-seg bd-seg--${segIdx % BD_SEG_MOD}${emph}${pickClass}"${pickAttrs} data-bd-label="${escapeAttr(label)}" data-bd-tr="${escapeAttr(tr)}" data-bd-gloss="${escapeAttr(gloss)}">${escapeHtml(span)}</span>`,
    );
    segIdx += 1;
    cursor = idx + span.length;
  }
  if (segIdx === 0) return escapeHtml(original);
  if (cursor < original.length) {
    chunks.push(escapeHtml(original.slice(cursor)));
  }
  return chunks.join("");
}

/** HISTORY_ICON same as sidepanel — refresh row */
const HISTORY_ICON_SVG = `<svg class="history-open-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`;

/** Lucide camera — foto modu (history butonunun solunda) */
const PHOTO_MODE_ICON_SVG = `<svg class="photo-mode-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`;

/** Lucide refresh-cw — tamamlanmış çeviri görünürken “yeniden analiz” (önbellekten veya taze) */
const REFRESH_ANALYZE_ICON_SVG = `<svg class="refresh-analyze-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/></svg>`;

const NAV_BACK_ICON_SVG = `<svg class="nav-back-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`;

/** Lucide bookmark — outline + fill (CSS ile tracked’de gösterim) */
const BOOKMARK_ICON_SVG = `<svg class="library-bookmark-svg" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path class="library-bookmark-svg__stroke" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><path class="library-bookmark-svg__fill" fill="currentColor" d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`;

export function renderResultMetaRow(
  ui: ExtensionUiLabels,
  badgeLabel: string,
  opts: {
    showNavBack?: boolean;
    /** false: yükleme gibi çeviri yokken meta satırında yenile düğmesini gizle (varsayılan: göster) */
    showRefreshAnalyze?: boolean;
    anchor?: { selectionText: string; parentSentence?: string };
    libraryBookmark?: {
      wordAnalysisId: string;
      trackedEntryId: string | null;
      /** Sunucu id’si yokken POST beklerken dolu yer imi görünümü */
      optimisticTracked?: boolean;
      trackTitle: string;
      untrackTitle: string;
    };
  } = {},
): string {
  const showNavBack = opts.showNavBack === true;
  const showRefresh = opts.showRefreshAnalyze !== false;
  const refreshBtn = showRefresh
    ? `<button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="refresh-analyze-btn" title="${escapeAttr(ui.refreshAnalyzeTitle)}" aria-label="${escapeAttr(ui.refreshAnalyzeTitle)}">${REFRESH_ANALYZE_ICON_SVG}</button>`
    : "";
  const bm = opts.libraryBookmark;
  const tracked =
    bm?.optimisticTracked === true ||
    Boolean(bm?.trackedEntryId && bm.trackedEntryId.length > 0);
  const bookmarkBtn =
    bm && bm.wordAnalysisId.length > 0
      ? `<button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon library-bookmark-btn${tracked ? " library-bookmark-btn--tracked" : ""}" id="library-bookmark-btn" data-word-analysis-id="${escapeAttr(bm.wordAnalysisId)}" data-tracked-entry-id="${escapeAttr(bm.trackedEntryId ?? "")}" title="${escapeAttr(tracked ? bm.untrackTitle : bm.trackTitle)}" aria-label="${escapeAttr(tracked ? bm.untrackTitle : bm.trackTitle)}" aria-pressed="${tracked ? "true" : "false"}">${BOOKMARK_ICON_SVG}</button>`
      : "";
  const photoBtn = `<button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="photo-mode-btn" title="${escapeAttr(ui.photoModeButtonTitle)}" aria-label="${escapeAttr(ui.photoModeButtonTitle)}">${PHOTO_MODE_ICON_SVG}</button>`;
  const historyBtn = `<button type="button" class="refresh-analyze-btn refresh-analyze-btn--icon" id="history-open-btn" title="${escapeAttr(ui.historyOpenTitle)}" aria-label="${escapeAttr(ui.historyOpenTitle)}">${HISTORY_ICON_SVG}</button>`;
  const navRowClass = showNavBack ? "result-meta-row result-meta-row--nav" : "result-meta-row";
  const backBtn = `<button type="button" class="nav-back-btn" id="nav-back-btn" title="${escapeAttr(ui.navBackTitle)}" aria-label="${escapeAttr(ui.navBackTitle)}" aria-hidden="${showNavBack ? "false" : "true"}" tabindex="${showNavBack ? "0" : "-1"}">${NAV_BACK_ICON_SVG}</button>`;
  const anchor =
    opts.anchor !== undefined
      ? `<div class="translate-selection-anchor" hidden data-selection="${escapeAttr(opts.anchor.selectionText)}" data-parent="${escapeAttr(opts.anchor.parentSentence ?? "")}"></div>`
      : "";
  return `
    <div class="${navRowClass}">
      <div class="result-meta-row__primary">
        ${backBtn}
        <span class="badge badge--lang" title="${escapeAttr(ui.badgeTitle)}"><span class="badge__icon" aria-hidden="true">✦</span>${escapeHtml(badgeLabel)}</span>
      </div>
      <div class="result-meta-actions">
        ${refreshBtn}
        ${bookmarkBtn}
        ${photoBtn}
        ${historyBtn}
      </div>
    </div>
    ${anchor}`;
}

export function renderTranslateEnvelopeHtml(
  envelope: TranslateSuccessEnvelope,
  selectionText: string,
  parentSentence: string | undefined,
  ui: ExtensionUiLabels,
  showNavBack = false,
  /**
   * Forms satırı morfoloji etiketleri (mapper / düzensiz parantezi): uzantı ayarlarındaki öğrenen hedef dili.
   * Verilmez veya boşsa `envelope.targetLang` kullanılır.
   */
  morphologyUiTargetLang?: string,
): string {
  const morphologyTargetLangEffective =
    typeof morphologyUiTargetLang === "string" &&
    morphologyUiTargetLang.trim().length > 0
      ? morphologyUiTargetLang.trim()
      : envelope.targetLang;

  const badge = metaBadgeFromEnvelope(envelope);

  const d = envelope.data as Record<string, unknown>;

  if (envelope.kind === "paragraph") {
    const translation = String((d as { translation?: string }).translation ?? "");
    const sentences = Array.isArray((d as { sentences?: unknown }).sentences)
      ? ((d as { sentences: { text: string }[] }).sentences)
      : [];
    /** Yan yana cümleler: 6 farklı ana renk döngüsü; 7. cümleden itibaren aynı indeks + repeat (kesik çizgi / ton). */
    const PARA_SENTENCE_HUE_COUNT = 6;
    const segs = sentences
      .map((s, i) => {
        const enc = encodeURIComponent(s.text);
        const hue = i % PARA_SENTENCE_HUE_COUNT;
        const repeat = Math.floor(i / PARA_SENTENCE_HUE_COUNT) > 0;
        const cls = `para-sentence-seg para-sentence-seg--${hue}${repeat ? " para-sentence-seg--repeat" : ""}`;
        return `<span class="${cls}" role="button" tabindex="0" data-sent="${enc}" title="${escapeAttr(ui.analyzeSegmentTitle)}">${escapeHtml(s.text)}</span>`;
      })
      .join(" ");
    return `
      ${renderResultMetaRow(ui, badge, {
        showNavBack,
        anchor: { selectionText, parentSentence },
      })}
      <div class="mode-grid mode-grid--paragraph">
        <div class="para-source-paragraph">
          <p class="para-sentence-flow">${segs}</p>
        </div>
        ${primaryTranslationCard(ui.sectionTranslation, translation)}
      </div>`;
  }

  if (envelope.kind === "sentence") {
    const translation = String((d as { translation?: string }).translation ?? "");
    const ff = String((d as { falseFriendsWarning?: string }).falseFriendsWarning ?? "");
    const bd = (d as { breakdown?: { parts?: unknown[] } }).breakdown;
    const parts = (bd?.parts ?? []) as {
      udType: string;
      originalSpan: string;
      segmentTranslations: string[];
      gloss: string;
      isEmphasis?: boolean;
      roleLabel?: string;
    }[];
    const annotated = buildUdAnnotatedHtml(selectionText, parts, {
      pickable: true,
      pickTitle: ui.analyzeSegmentTitle,
    });
    const fpRaw = (d as { fixedPhrases?: unknown }).fixedPhrases;
    const fixedPhrases = Array.isArray(fpRaw)
      ? (fpRaw as { sourceSpan?: string; meaningInTarget?: string }[])
          .map((x) => ({
            sourceSpan: String(x?.sourceSpan ?? "").trim(),
            meaningInTarget: String(x?.meaningInTarget ?? "").trim(),
          }))
          .filter((x) => x.sourceSpan.length > 0 && x.meaningInTarget.length > 0)
      : [];
    const phrasesBlock =
      fixedPhrases.length === 0
        ? ""
        : `
        <section class="content-block content-block--sentence-phrases">
          <h2 class="section-title">${escapeHtml(ui.sectionSentencePhrases)}</h2>
          <p class="section-subhint muted">${escapeHtml(ui.sentencePhrasesSubhint)}</p>
          <div class="section-body">
            <ul class="list list-plain phrase-list">${fixedPhrases
              .map(
                (p) =>
                  `<li class="phrase-item phrase-item--pickable" role="button" tabindex="0" title="${escapeAttr(ui.analyzePhraseTitle)}" data-phrase-text="${escapeAttr(p.sourceSpan)}"><span class="phrase-item__source">${escapeHtml(p.sourceSpan)}</span><span class="phrase-item__sep"> — </span><span class="phrase-item__meaning">${escapeHtml(p.meaningInTarget)}</span></li>`,
              )
              .join("")}</ul>
          </div>
        </section>`;
    return `
      ${renderResultMetaRow(ui, badge, {
        showNavBack,
        anchor: { selectionText, parentSentence },
      })}
      <div class="mode-grid mode-grid--sentence">
        <div class="source-hero source-hero--sentence">
          <p class="source-hero__word">${escapeHtml(selectionText)}</p>
        </div>
        ${primaryTranslationCard(ui.sectionTranslation, translation)}
        ${warningBox(ff)}
        <section class="content-block">
          <h2 class="section-title">${escapeHtml(ui.sectionBreakdown)}</h2>
          <p class="section-subhint muted">${escapeHtml(ui.breakdownSubhint)}</p>
          <div class="section-body"><p class="text breakdown-annotated">${annotated}</p></div>
        </section>
        ${phrasesBlock}
      </div>`;
  }

  if (envelope.kind === "phrase") {
    const literal = String((d as { literalTranslation?: string }).literalTranslation ?? "");
    const idiomatic = String((d as { idiomaticTranslation?: string }).idiomaticTranslation ?? "");
    const breakdown = (d as {
      breakdown?: {
        parts?: unknown[];
        tenseAndConjugation?: string;
        prepositionsOrCases?: string;
      };
    }).breakdown;
    const parts = (breakdown?.parts ?? []) as {
      udType: string;
      originalSpan: string;
      segmentTranslations: string[];
      gloss: string;
      isEmphasis?: boolean;
    }[];
    const annotated = buildUdAnnotatedHtml(selectionText, parts, {
      pickable: true,
      pickTitle: ui.analyzeSegmentTitle,
    });
    const ff = String((d as { falseFriendsWarning?: string }).falseFriendsWarning ?? "");
    return `
      ${renderResultMetaRow(ui, badge, {
        showNavBack,
        anchor: { selectionText, parentSentence },
      })}
      <div class="mode-grid mode-grid--phrase">
        <div class="source-hero source-hero--sentence">
          <p class="source-hero__word">${escapeHtml(selectionText)}</p>
        </div>
        ${primaryTranslationCard(
          ui.sectionTranslation,
          idiomatic,
          literal.trim() || undefined,
          literal.trim() ? "translation-card__literal-gloss" : undefined,
          undefined,
        )}
        ${warningBox(ff)}
        ${sectionCard(ui.sectionPhraseTense, breakdown?.tenseAndConjugation ?? "")}
        ${sectionCard(ui.sectionPhrasePrep, breakdown?.prepositionsOrCases ?? "")}
        <section class="content-block">
          <h2 class="section-title">${escapeHtml(ui.sectionBreakdown)}</h2>
          <div class="section-body"><p class="text breakdown-annotated">${annotated}</p></div>
        </section>
      </div>`;
  }

  /* word */
  const isUniversal =
    (d as { grammarSchemaVersion?: number }).grammarSchemaVersion === 2 ||
    (typeof (d as { metadata?: unknown }).metadata === "object" &&
      (d as { metadata?: { typologyTag?: string } }).metadata !== null &&
      typeof (d as { metadata?: { typologyTag?: string } }).metadata?.typologyTag === "string");

  let pronunciationRule: string;
  let posForHero = "";
  let genderArticle = "";
  /** Evrensel kelime: genderInfo.gender (MASCULINE …) — fusional ikinci parça yedeği */
  let heroGenderLexical = "";
  let wordTypologyTag = "";
  let heroToneMark = "";
  let heroToneDesc = "";
  let direct: string;
  let senseRaw: unknown;
  let infl: { form: string; glossInTarget: string; grammarNoteSource: string }[];
  let syn: string[];
  let ant: string[];
  let examples: { source: string; target: string }[];
  let ff: string;
  let morphologyExtras = "";
  let collocations: string[] = [];

  if (isUniversal) {
    const md = (d.metadata ?? {}) as Record<string, unknown>;
    const sem = (d.semantics ?? {}) as Record<string, unknown>;
    const morph = (d.morphology ?? {}) as Record<string, unknown>;
    const pron = (d.pronunciation ?? {}) as Record<string, unknown>;
    pronunciationRule = String(pron.ipa ?? "").trim();
    const typTag = String(md.typologyTag ?? "");
    wordTypologyTag = typTag;
    posForHero = String(md.pos ?? "").trim();
    direct = String(sem.directTranslation ?? "");
    senseRaw = sem.senseAlternativesByPos;
    collocations = Array.isArray(sem.collocations)
      ? sem.collocations.filter((c): c is string => typeof c === "string")
      : [];
    const inflRaw = Array.isArray(morph.inflections) ? morph.inflections : [];
    infl = inflRaw.map((row) => {
      const r = row as Record<string, unknown>;
      const lab = String(r.label ?? "").trim();
      const irr = Boolean(r.isIrregular);
      const gram = resolveUniversalInflectionGrammarDisplay({
        label: lab,
        grammarNoteSource: String(r.grammarNoteSource ?? ""),
        aspect:
          typeof r.aspect === "string"
            ? r.aspect
            : r.aspect === null || r.aspect === undefined
              ? null
              : String(r.aspect),
        isIrregular: irr,
        targetLang: morphologyTargetLangEffective,
      });
      return {
        form: String(r.form ?? ""),
        glossInTarget: String(r.glossInTarget ?? ""),
        grammarNoteSource: gram,
      };
    });
    syn = Array.isArray(d.synonyms) ? (d.synonyms as string[]) : [];
    ant = Array.isArray(d.antonyms) ? (d.antonyms as string[]) : [];
    examples = Array.isArray(d.examples)
      ? (d.examples as { source: string; target: string }[])
      : [];
    ff = String(d.falseFriendsWarning ?? "");

    const partsRaw = morph.parts;
    const showPartsTable =
      typTag === "AGGLUTINATIVE" &&
      partsRaw !== null &&
      partsRaw !== undefined &&
      Array.isArray(partsRaw);
    if (showPartsTable) {
      const rows = (partsRaw as unknown[])
        .map((row) => {
          const r = row as Record<string, unknown>;
          const seg = String(r.segment ?? "").trim();
          const fn = String(r.function ?? "").trim();
          const ty = String(r.type ?? "").trim();
          if (!seg) return "";
          return `<tr><td>${escapeHtml(seg)}</td><td class="muted">${escapeHtml(ty)}</td><td>${escapeHtml(fn)}</td></tr>`;
        })
        .filter(Boolean)
        .join("");
      if (rows.length > 0) {
        morphologyExtras += `<section class="surface-card lf-morph-parts"><h2 class="surface-card__title">Morphemes</h2><table class="lf-mini-table lf-mini-table--3col"><thead><tr><th>Segment</th><th>Type</th><th>Function</th></tr></thead><tbody>${rows}</tbody></table></section>`;
      }
    }

    const gi = morph.genderInfo;
    if (typeof gi === "object" && gi !== null) {
      const g = gi as Record<string, unknown>;
      genderArticle = String(g.article ?? "").trim();
      heroGenderLexical = String(g.gender ?? "").trim();
    }

    const tn = morph.tone;
    if (typeof tn === "object" && tn !== null) {
      const t = tn as Record<string, unknown>;
      heroToneMark = String(t.mark ?? "").trim();
      heroToneDesc = String(t.description ?? "").trim();
      if (heroToneMark || heroToneDesc) {
        morphologyExtras += `<section class="surface-card"><h2 class="surface-card__title">Tone</h2><p class="text">${escapeHtml([heroToneMark, heroToneDesc].filter(Boolean).join(" — "))}</p></section>`;
      }
    }

    const rs = morph.rootSystem;
    if (typeof rs === "object" && rs !== null) {
      const r = rs as Record<string, unknown>;
      const root = String(r.root ?? "").trim();
      const pat = String(r.pattern ?? "").trim();
      if (root || pat) {
        morphologyExtras += `<section class="surface-card surface-card--root-pattern lf-root-pattern-card"><h2 class="surface-card__title">${escapeHtml(ui.sectionRootPattern)}</h2><p class="text mono">${escapeHtml(root)} · ${escapeHtml(pat)}</p></section>`;
      }
    }
  } else {
    pronunciationRule = String((d as { pronunciationRule?: string }).pronunciationRule ?? "");
    posForHero = String((d as { udHeadCategory?: string }).udHeadCategory ?? "").trim();
    direct = String((d as { directTranslation?: string }).directTranslation ?? "");
    senseRaw = (d as { senseAlternativesByPos?: unknown }).senseAlternativesByPos;
    infl = Array.isArray((d as { inflections?: unknown[] }).inflections)
      ? ((d as {
          inflections: { form: string; glossInTarget: string; grammarNoteSource: string }[];
        }).inflections)
      : [];
    syn = Array.isArray((d as { synonyms?: string[] }).synonyms)
      ? (d as { synonyms: string[] }).synonyms
      : [];
    ant = Array.isArray((d as { antonyms?: string[] }).antonyms)
      ? (d as { antonyms: string[] }).antonyms
      : [];
    examples = Array.isArray((d as { examples?: { source: string; target: string }[] }).examples)
      ? (d as { examples: { source: string; target: string }[] }).examples
      : [];
    ff = String((d as { falseFriendsWarning?: string }).falseFriendsWarning ?? "");
  }

  const heroGramHintHtml = isUniversal
    ? buildWordHeroGrammarHintUniversal(posForHero, wordTypologyTag, {
        article: genderArticle,
        gender: heroGenderLexical,
        toneMark: heroToneMark,
        toneDesc: heroToneDesc,
      })
    : posForHero.length > 0 || genderArticle.length > 0
      ? buildWordHeroGrammarHintHtml(posForHero || "X", genderArticle)
      : "";

  const pronRow =
    pronunciationRule.trim().length > 0
      ? `<p class="source-hero__pron muted small">${escapeHtml(pronunciationRule.trim())}</p>`
      : "";

  const senseBlock = buildWordSenseAlternativesHtml(senseRaw);

  const pickTitle = escapeAttr(ui.analyzeSegmentTitle);
  const inflRows = infl
    .map((x) => {
      const form = String(x.form ?? "").trim();
      const gloss = String(x.glossInTarget ?? "");
      const gram = String(x.grammarNoteSource ?? "");
      const targetCell = formatDictionaryInflectionTargetHtml(gloss, gram);
      if (!form) {
        return `<tr><td></td><td class="lf-inflection__target">${targetCell}</td></tr>`;
      }
      return `<tr><td class="lf-word-pickable" role="button" tabindex="0" title="${pickTitle}" data-pick-text="${escapeAttr(form)}">${escapeHtml(form)}</td><td class="lf-inflection__target">${targetCell}</td></tr>`;
    })
    .join("");
  const inflTable =
    inflRows.length > 0
      ? `<section class="surface-card"><h2 class="surface-card__title">${escapeHtml(ui.sectionWordForms)}</h2><table class="lf-mini-table"><tbody>${inflRows}</tbody></table></section>`
      : "";

  const exLis = examples
    .map((ex) => {
      const src = String(ex.source ?? "").trim();
      const tgt = String(ex.target ?? "");
      const srcPick =
        src.length > 0
          ? `<p class="text lf-word-pickable" role="button" tabindex="0" title="${pickTitle}" data-pick-text="${escapeAttr(src)}">${escapeHtml(src)}</p>`
          : `<p class="text">${escapeHtml(src)}</p>`;
      return `<li class="example-item">${srcPick}<p class="example-note muted">${escapeHtml(tgt)}</p></li>`;
    })
    .join("");

  const synItems = syn.filter((x) => String(x).trim().length > 0);
  const synSection =
    synItems.length > 0
      ? `<section class="surface-card"><h2 class="surface-card__title">${escapeHtml(ui.sectionSynonyms)}</h2><ul class="surface-list">${synItems
          .map(
            (x) =>
              `<li class="lf-word-pickable" role="button" tabindex="0" title="${pickTitle}" data-pick-text="${escapeAttr(String(x).trim())}">${escapeHtml(String(x).trim())}</li>`,
          )
          .join("")}</ul></section>`
      : "";

  const antItems = ant.filter((x) => String(x).trim().length > 0);
  const antSection =
    antItems.length > 0
      ? `<section class="surface-card"><h2 class="surface-card__title">${escapeHtml(ui.sectionAntonyms)}</h2><ul class="surface-list">${antItems
          .map(
            (x) =>
              `<li class="lf-word-pickable" role="button" tabindex="0" title="${pickTitle}" data-pick-text="${escapeAttr(String(x).trim())}">${escapeHtml(String(x).trim())}</li>`,
          )
          .join("")}</ul></section>`
      : "";

  const hasAnyExample = examples.some(
    (ex) => String(ex.source ?? "").trim().length > 0 || String(ex.target ?? "").trim().length > 0,
  );
  const examplesSection = hasAnyExample
    ? `<section class="content-block"><h2 class="section-title">${escapeHtml(ui.sectionExamples)}</h2><ul class="list list-plain">${exLis}</ul></section>`
    : "";

  const collocationsItems = collocations.filter((x) => String(x).trim().length > 0);
  const collocationsSection =
    collocationsItems.length > 0
      ? `<section class="surface-card"><h2 class="surface-card__title">${escapeHtml(ui.sectionCollocations)}</h2><ul class="surface-list">${collocationsItems
          .map((x) => `<li>${escapeHtml(String(x).trim())}</li>`)
          .join("")}</ul></section>`
      : "";

  const rawWa =
    typeof envelope.wordAnalysisId === "string" ? envelope.wordAnalysisId.trim() : "";
  const rawRecord =
    typeof envelope.recordId === "string" ? envelope.recordId.trim() : "";
  /** Global kelime önbelleği yanıtlarında recordId ile wordAnalysisId aynı v0 satırıdır; bazı istemcilerde yalnız biri gelebilir. */
  const waId =
    rawWa.length > 0
      ? rawWa
      : envelope.legacyWordCache === true && rawRecord.length > 0
        ? rawRecord
        : "";
  const libTrack =
    envelope.libraryTrackedEntryId !== undefined && envelope.libraryTrackedEntryId !== null
      ? String(envelope.libraryTrackedEntryId).trim()
      : "";
  const libraryBookmark =
    waId.length > 0
      ? {
          wordAnalysisId: waId,
          trackedEntryId: libTrack.length > 0 ? libTrack : null,
          optimisticTracked: envelope.libraryTrackedOptimistic === true,
          trackTitle: ui.libraryBookmarkTrackTitle,
          untrackTitle: ui.libraryBookmarkUntrackTitle,
        }
      : undefined;

  return `
    ${renderResultMetaRow(ui, badge, {
      showNavBack,
      anchor: { selectionText, parentSentence },
      libraryBookmark,
    })}
    <div class="mode-grid mode-grid--word lf-word-grid">
      <div class="source-hero source-hero--word">
        <p class="source-hero__word">${escapeHtml(selectionText)}${heroGramHintHtml}</p>
        ${pronRow}
      </div>
      ${primaryTranslationCard(ui.quickGlossTitle, direct, undefined, undefined, senseBlock)}
      ${warningBox(ff)}
      ${morphologyExtras}
      ${inflTable}
      ${collocationsSection}
      ${synSection}
      ${antSection}
      ${examplesSection}
    </div>`;
}

export function wireTranslateEnvelopeInteractions(
  root: HTMLElement,
  ctx: { selectionText: string; parentSentence?: string },
): void {
  root.querySelector("#refresh-analyze-btn")?.addEventListener("click", () => {
    void chrome.runtime.sendMessage({
      type: "TRANSLATE",
      text: ctx.selectionText,
      refresh: true,
      ...(ctx.parentSentence?.trim()
        ? { parentSentence: ctx.parentSentence.trim() }
        : {}),
    });
  });

  const anchor = root.querySelector(".translate-selection-anchor");
  const anchorParent =
    anchor instanceof HTMLElement ? anchor.dataset.parent?.trim() ?? "" : "";
  const anchorSelection =
    anchor instanceof HTMLElement ? anchor.dataset.selection?.trim() ?? "" : "";
  /** Paragraf chip’i: üst metin paragraf bağlamı */
  const fullPara = anchorParent || ctx.selectionText;
  /**
   * Kelime / segment / kalıp tıklaması: kaynak dil için tam cümle bağlamı.
   * data-selection = analiz edilen cümle (cümle modunda bütün cümle).
   */
  const contextSentenceForDrill = anchorSelection || ctx.selectionText.trim();

  function sendDrill(text: string): void {
    const t = text.trim();
    if (!t) return;
    void chrome.runtime.sendMessage({
      type: "TRANSLATE",
      text: t,
      parentSentence: contextSentenceForDrill,
      drillDown: true,
    });
  }

  root.querySelectorAll<HTMLElement>(".para-sentence-seg[data-sent]").forEach((el) => {
    const run = () => {
      const raw = el.dataset.sent;
      if (!raw) return;
      let sentence = "";
      try {
        sentence = decodeURIComponent(raw);
      } catch {
        return;
      }
      if (!sentence.trim()) return;
      void chrome.runtime.sendMessage({
        type: "TRANSLATE",
        text: sentence.trim(),
        parentSentence: fullPara.trim(),
        drillDown: true,
      });
    };
    el.addEventListener("click", (e) => {
      e.preventDefault();
      run();
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      run();
    });
  });

  root.querySelectorAll<HTMLElement>(".bd-seg--pickable").forEach((el) => {
    const onActivate = (e: Event) => {
      e.preventDefault();
      const text = (el.textContent ?? "").trim();
      sendDrill(text);
    };
    el.addEventListener("click", onActivate);
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      onActivate(e);
    });
  });

  root.querySelectorAll<HTMLElement>(".phrase-item--pickable").forEach((el) => {
    const onActivate = (e: Event) => {
      e.preventDefault();
      const text = el.dataset.phraseText?.trim() ?? "";
      sendDrill(text);
    };
    el.addEventListener("click", onActivate);
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      onActivate(e);
    });
  });

  root.querySelectorAll<HTMLElement>(".lf-word-pickable[data-pick-text]").forEach((el) => {
    const onActivate = (e: Event) => {
      e.preventDefault();
      const text = el.dataset.pickText?.trim() ?? "";
      sendDrill(text);
    };
    el.addEventListener("click", onActivate);
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      onActivate(e);
    });
  });

  root.querySelector("#library-bookmark-btn")?.addEventListener("click", (e) => {
    e.preventDefault();
    void handleLibraryBookmarkToggle(root);
  });
}

async function handleLibraryBookmarkToggle(root: HTMLElement): Promise<void> {
  const btn = root.querySelector("#library-bookmark-btn");
  if (!(btn instanceof HTMLButtonElement)) return;
  const wa = btn.dataset.wordAnalysisId?.trim() ?? "";
  if (!wa) return;

  const { apiOrigin, extensionAuthenticated, translateUi } =
    await chrome.storage.local.get([
      "apiOrigin",
      "extensionAuthenticated",
      "translateUi",
    ]);
  if (extensionAuthenticated !== true) return;
  const origin =
    typeof apiOrigin === "string" && apiOrigin.length > 0
      ? apiOrigin.replace(/\/$/, "")
      : "";
  if (!origin) return;

  const prev = translateUi as TranslateUiState | undefined;
  if (
    prev?.status !== "done" ||
    prev.source !== "translate" ||
    prev.envelope.kind !== "word"
  ) {
    return;
  }

  const env = prev.envelope;
  const realIdRaw =
    typeof env.libraryTrackedEntryId === "string"
      ? env.libraryTrackedEntryId.trim()
      : "";
  const realId = realIdRaw.length > 0 ? realIdRaw : "";
  const optimistic = env.libraryTrackedOptimistic === true;

  /** POST beklerken ikinci tıklama: sadece beklemede kaldır, fetch’i iptal et */
  if (optimistic && !realId) {
    bookmarkToggleAbortByWordAnalysisId.get(wa)?.abort();
    bookmarkToggleAbortByWordAnalysisId.delete(wa);
    await patchTranslateWordEnvelope({ libraryTrackedOptimistic: false });
    return;
  }

  bookmarkToggleAbortByWordAnalysisId.get(wa)?.abort();
  const ac = new AbortController();
  bookmarkToggleAbortByWordAnalysisId.set(wa, ac);

  const rollback = cloneTranslateUiForRollback(prev);

  const controllerStillCurrent = (): boolean =>
    bookmarkToggleAbortByWordAnalysisId.get(wa) === ac;

  try {
    if (realId && !optimistic) {
      await patchTranslateWordEnvelope({
        libraryTrackedEntryId: null,
        libraryTrackedOptimistic: false,
      });
      const res = await fetch(
        `${origin}/api/library/entries/${encodeURIComponent(realId)}`,
        { method: "DELETE", credentials: "include", signal: ac.signal },
      );
      if (!controllerStillCurrent()) return;
      if (!res.ok) {
        await chrome.storage.local.set({ translateUi: rollback });
      } else {
        void chrome.runtime.sendMessage({ type: "FETCH_LIBRARY_RECENT" });
      }
      if (bookmarkToggleAbortByWordAnalysisId.get(wa) === ac) {
        bookmarkToggleAbortByWordAnalysisId.delete(wa);
      }
      return;
    }

    if (!realId && !optimistic) {
      await patchTranslateWordEnvelope({ libraryTrackedOptimistic: true });
      const res = await fetch(`${origin}/api/community`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wordAnalysisId: wa }),
        signal: ac.signal,
      });
      if (!controllerStillCurrent()) return;
      if (!res.ok) {
        await chrome.storage.local.set({ translateUi: rollback });
        if (bookmarkToggleAbortByWordAnalysisId.get(wa) === ac) {
          bookmarkToggleAbortByWordAnalysisId.delete(wa);
        }
        return;
      }
      const j = (await res.json()) as {
        ok?: boolean;
        data?: { trackedEntryId?: string | null };
      };
      if (!controllerStillCurrent()) return;
      if (j.ok !== true || !j.data) {
        await chrome.storage.local.set({ translateUi: rollback });
        if (bookmarkToggleAbortByWordAnalysisId.get(wa) === ac) {
          bookmarkToggleAbortByWordAnalysisId.delete(wa);
        }
        return;
      }
      const nextLibraryTrackedEntryId = j.data.trackedEntryId
        ? String(j.data.trackedEntryId)
        : null;
      await patchTranslateWordEnvelope({
        libraryTrackedEntryId: nextLibraryTrackedEntryId,
        libraryTrackedOptimistic: false,
      });
      if (bookmarkToggleAbortByWordAnalysisId.get(wa) === ac) {
        bookmarkToggleAbortByWordAnalysisId.delete(wa);
      }
      void chrome.runtime.sendMessage({ type: "FETCH_LIBRARY_RECENT" });
      return;
    }
  } catch (err: unknown) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    if (!aborted) {
      await chrome.storage.local.set({ translateUi: rollback });
    }
    if (bookmarkToggleAbortByWordAnalysisId.get(wa) === ac) {
      bookmarkToggleAbortByWordAnalysisId.delete(wa);
    }
  }
}
