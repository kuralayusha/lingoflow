import { DEFAULT_APP_ORIGIN } from "./config";
import { lf, lfPreview } from "./ext-logger";
import {
  isLearnerAnalysisJson,
  isTranslateSuccessEnvelope,
  metaBadgeFromClassifiedProgress,
  metaBadgeFromDoneUi,
  metaBadgeFromEnvelope,
  metaBadgeFromLearner,
  metaBadgeLoadingPlaceholder,
  type TranslateSuccessEnvelope,
  type TranslateUiState,
} from "./translate-envelope";

const fetchExt = (url: string, init?: RequestInit) =>
  fetch(url, { ...init, credentials: "include" });

/** Do not retrigger side panel drill scrolling after re-analyze / refresh */
function clearExtensionTranslateSkipDrillSlide(): void {
  void chrome.storage.local.remove("extensionTranslateSkipDrillSlide");
}

/** Rapid consecutive TRANSLATE: only the latest request updates the panel; older ones only refresh history */
let latestTranslateRequestId = 0;

/** Active TRANSLATE request — used to abandon it when navigating back during loading */
const EXTENSION_TRANSLATE_INFLIGHT_REQUEST_ID =
  "extensionTranslateInflightRequestId" as const;
/** Drill back before the response arrives: update history only, not the panel */
const EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS =
  "extensionTranslateAbandonedRequestIds" as const;

async function isTranslateRequestAbandoned(requestId: number): Promise<boolean> {
  const snap = await chrome.storage.local.get(EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS);
  const arr =
    (snap[EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS] as number[] | undefined) ?? [];
  return arr.includes(requestId);
}

async function consumeAbandonedTranslateRequestId(requestId: number): Promise<void> {
  const snap = await chrome.storage.local.get(EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS);
  const arr =
    (snap[EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS] as number[] | undefined) ?? [];
  const next = arr.filter((id) => id !== requestId);
  if (next.length === arr.length) return;
  await chrome.storage.local.set({ [EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS]: next });
}

/** Deep dive response arrived after the user navigated up: refresh history, leave the panel */
async function discardDrillUiIfAbandoned(
  requestId: number,
  opts?: { drillDown?: boolean; refresh?: boolean },
): Promise<boolean> {
  if (opts?.drillDown !== true || opts?.refresh === true) return false;
  if (!(await isTranslateRequestAbandoned(requestId))) return false;
  await consumeAbandonedTranslateRequestId(requestId);
  clearExtensionTranslateSkipDrillSlide();
  void fetchTranslateHistory();
  lf.info("bg", "Deep dive abandoned — result only reflected in history", {
    requestId: requestId,
  });
  return true;
}

function skipIfTranslateSuperseded(requestId: number): boolean {
  if (requestId === latestTranslateRequestId) return false;
  void consumeAbandonedTranslateRequestId(requestId);
  void fetchTranslateHistory();
  return true;
}

const NDJSON_ACCEPT = "application/json, application/x-ndjson";

function isEnvelopeKind(
  k: unknown,
): k is TranslateSuccessEnvelope["kind"] {
  return (
    k === "paragraph" ||
    k === "sentence" ||
    k === "phrase" ||
    k === "word"
  );
}

/**
 * POST /api/translate NDJSON: "classified" progress line, then the full body or an _httpStatus error.
 * Progress lines write the badge to storage (the side panel listens to storage).
 */
async function* ndjsonObjectLines(res: Response): AsyncGenerator<Record<string, unknown>> {
  const reader = res.body?.getReader();
  if (!reader) return;
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    buf += dec.decode(value ?? new Uint8Array(), { stream: !done });
    if (done) break;
    for (;;) {
      const nl = buf.indexOf("\n");
      if (nl < 0) break;
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        yield JSON.parse(line) as Record<string, unknown>;
      } catch {
        /* skip malformed chunk */
      }
    }
  }
  const tail = buf.trim();
  if (tail) {
    try {
      yield JSON.parse(tail) as Record<string, unknown>;
    } catch {
      /* ignore */
    }
  }
}

/**
 * POST /api/translate|translate-photo NDJSON:
 * classified → meta badge (+ photo extractedText on loading hero); skill_partial ignored;
 * final body/error last. No progressive skeleton UI.
 */
async function consumeNdjsonTranslateResponse(
  res: Response,
  requestId: number,
): Promise<Record<string, unknown> | undefined> {
  let lastObject: Record<string, unknown> | undefined;
  for await (const obj of ndjsonObjectLines(res)) {
    if (skipIfTranslateSuperseded(requestId)) return undefined;
    if (await isTranslateRequestAbandoned(requestId)) return undefined;
    if (
      obj.phase === "classified" &&
      obj.ok === true &&
      typeof obj.sourceLang === "string" &&
      typeof obj.targetLang === "string" &&
      isEnvelopeKind(obj.kind)
    ) {
      const extractedText =
        typeof obj.extractedText === "string" ? obj.extractedText : undefined;
      const patch: Record<string, unknown> = {
        extensionLastMetaBadgeLabel: metaBadgeFromClassifiedProgress(
          obj.sourceLang,
          obj.targetLang,
          obj.kind,
        ),
      };
      if (extractedText && extractedText.trim().length > 0) {
        const snap = await chrome.storage.local.get("translateUi");
        const cur = snap.translateUi as TranslateUiState | undefined;
        if (cur?.status === "loading") {
          patch.translateUi = {
            ...cur,
            sourceText: extractedText.trim(),
          } satisfies TranslateUiState;
        }
      }
      await chrome.storage.local.set(patch);
      continue;
    }
    if (obj.phase === "skill_partial") {
      continue;
    }
    lastObject = obj;
  }
  return lastObject;
}

chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local.get("apiOrigin").then((data) => {
    if (typeof data.apiOrigin !== "string" || !data.apiOrigin) {
      void chrome.storage.local.set({ apiOrigin: DEFAULT_APP_ORIGIN });
    }
  });
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  void syncSettingsFromServer();
});

async function getApiOrigin(): Promise<string> {
  const { apiOrigin } = await chrome.storage.local.get("apiOrigin");
  if (typeof apiOrigin === "string" && apiOrigin.length > 0) {
    return apiOrigin.replace(/\/$/, "");
  }
  return DEFAULT_APP_ORIGIN;
}

function originFromUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function appendCandidate(
  set: Set<string>,
  value: string | null,
  expectedScheme: string,
): void {
  if (!value) return;
  if (!value.startsWith(expectedScheme)) return;
  set.add(value.replace(/\/$/, ""));
}

async function discoverApiOriginCandidates(
  currentOrigin: string,
): Promise<string[]> {
  const expectedScheme = currentOrigin.startsWith("http://")
    ? "http://"
    : "https://";
  const set = new Set<string>([currentOrigin]);
  const tabs = await chrome.tabs.query({});

  for (const tab of tabs) {
    appendCandidate(set, originFromUrl(tab.url), expectedScheme);
  }

  if (currentOrigin.includes("localhost")) {
    set.add(currentOrigin.replace("localhost", "127.0.0.1"));
  } else if (currentOrigin.includes("127.0.0.1")) {
    set.add(currentOrigin.replace("127.0.0.1", "localhost"));
  }

  return Array.from(set);
}

async function fetchSettings(
  origin: string,
): Promise<SettingsGetResponse | null> {
  try {
    const res = await fetchExt(`${origin}/api/settings`);
    return (await res.json()) as SettingsGetResponse;
  } catch {
    return null;
  }
}

type SettingsGetResponse = {
  ok?: boolean;
  authenticated?: boolean;
  targetLanguage?: string;
  extensionUi?: Record<string, string>;
  autoAddToLibrary?: boolean;
};

async function applySettingsPatch(data: SettingsGetResponse): Promise<void> {
  if (!data.ok) return;
  const authenticated = data.authenticated === true;
  const patch: Record<string, unknown> = {};
  /** Cookies often are not sent on SW → localhost requests; do not drop the session on false (the content tab verifies). */
  if (authenticated) {
    patch.extensionAuthenticated = true;
  }
  if (data.extensionUi && typeof data.extensionUi === "object") {
    patch.extensionUi = data.extensionUi;
    patch.extensionUiLang = data.targetLanguage ?? "en";
  }
  if (typeof data.autoAddToLibrary === "boolean") {
    patch.extensionAutoAddToLibrary = data.autoAddToLibrary;
  }
  if (Object.keys(patch).length > 0) {
    await chrome.storage.local.set(patch);
  }

  if (authenticated) {
    const prev = await chrome.storage.local.get("translateUi");
    const ui = prev.translateUi as TranslateUiState | undefined;
    if (ui?.status === "logged_out") {
      await chrome.storage.local.set({ translateUi: { status: "idle" } });
    }
    void fetchTranslateHistory();
  }
}

type HistoryRecentItem = {
  id: string;
  kind: string;
  term: string;
  gloss: string;
  sourceLang: string;
  targetLang: string;
  createdAt: string;
};

/** Side panel settings — synced with history; avoids flicker on open */
async function refreshExtensionSettingsPanelCache(): Promise<void> {
  const { extensionAuthenticated } = await chrome.storage.local.get(
    "extensionAuthenticated",
  );
  if (extensionAuthenticated !== true) {
    await chrome.storage.local.remove("extensionSettingsPanelCache");
    return;
  }
  const origin = await getApiOrigin();
  try {
    const res = await fetchExt(`${origin}/api/settings`);
    const j = (await res.json()) as {
      ok?: boolean;
      authenticated?: boolean;
      name?: string;
      email?: string;
      sourceLanguage?: string | null;
      targetLanguage?: string;
      autoAddToLibrary?: boolean;
    };
    if (!j.ok) return;
    if (j.authenticated !== true) {
      await chrome.storage.local.remove("extensionSettingsPanelCache");
      return;
    }
    const display =
      (j.name && String(j.name).trim()) ||
      (j.email && String(j.email).trim()) ||
      "—";
    const srcRaw = j.sourceLanguage;
    const sourceLanguage =
      srcRaw == null || String(srcRaw).trim() === ""
        ? null
        : String(srcRaw).trim();
    const targetLanguage = (j.targetLanguage ?? "en").trim() || "en";
    await chrome.storage.local.set({
      extensionSettingsPanelCache: {
        authenticated: true as const,
        displayName: display,
        sourceLanguage,
        targetLanguage,
        autoAddToLibrary: j.autoAddToLibrary !== false,
        fetchedAt: Date.now(),
      },
    });
  } catch {
    /* keep the previous cache */
  }
}

/** Empty translation area + reload settings, history and settings cache from the server */
async function fullExtensionResync(): Promise<void> {
  await chrome.storage.local.set({
    translateUi: { status: "idle" },
    extensionTranslateNavStack: [],
    extensionPanelSurface: "translate",
    extensionLibrarySubView: "list",
  });
  await chrome.storage.local.remove([
    "extensionTranslateMainSlide",
    "extensionTranslateNavBackOutgoing",
    "extensionTranslateSkipDrillSlide",
    "extensionLastMetaBadgeLabel",
  ]);
  await syncSettingsFromServer();
  await fetchTranslateHistory();
}

async function fetchTranslateHistory(): Promise<void> {
  const { extensionAuthenticated } = await chrome.storage.local.get(
    "extensionAuthenticated",
  );
  if (extensionAuthenticated !== true) {
    await chrome.storage.local.set({
      extensionLibraryRecent: {
        items: [] as HistoryRecentItem[],
        loading: false,
        fetchedAt: Date.now(),
      },
    });
    await chrome.storage.local.remove("extensionSettingsPanelCache");
    return;
  }

  const prev = (await chrome.storage.local.get("extensionLibraryRecent"))
    .extensionLibraryRecent as
    | { items?: HistoryRecentItem[]; fetchedAt?: number }
    | undefined;
  const keepItems = Array.isArray(prev?.items) ? prev!.items! : [];

  await chrome.storage.local.set({
    extensionLibraryRecent: {
      items: keepItems,
      loading: true,
      fetchedAt: prev?.fetchedAt,
    },
  });

  const origin = await getApiOrigin();
  try {
    const res = await fetchExt(`${origin}/api/translate/history`);
    if (res.status === 401) {
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
        extensionLibraryRecent: {
          items: [],
          loading: false,
          fetchedAt: Date.now(),
        },
      });
      await chrome.storage.local.remove("extensionSettingsPanelCache");
      return;
    }
    const data = (await res.json()) as {
      ok?: boolean;
      data?: { items?: HistoryRecentItem[] };
    };
    if (data.ok && data.data?.items) {
      const items = data.data.items.map((item) => ({
        id: String(item.id),
        kind: String(item.kind),
        term: item.term,
        gloss: item.gloss,
        sourceLang: item.sourceLang,
        targetLang: item.targetLang,
        createdAt: item.createdAt,
      }));
      await chrome.storage.local.set({
        extensionLibraryRecent: {
          items,
          loading: false,
          fetchedAt: Date.now(),
        },
      });
      await refreshExtensionSettingsPanelCache();
    } else {
      await chrome.storage.local.set({
        extensionLibraryRecent: {
          items: [],
          loading: false,
          errorMessage: "bad_response",
          fetchedAt: Date.now(),
        },
      });
      await refreshExtensionSettingsPanelCache();
    }
  } catch {
    await chrome.storage.local.set({
      extensionLibraryRecent: {
        items: keepItems,
        loading: false,
        errorMessage: "network",
        fetchedAt: Date.now(),
      },
    });
    await refreshExtensionSettingsPanelCache();
  }
}

function envelopeFromHistoryDetailPayload(
  raw: Record<string, unknown>,
): TranslateSuccessEnvelope | null {
  const waRaw = raw.wordAnalysisId;
  const waStr = typeof waRaw === "string" ? waRaw.trim() : "";

  let libraryTrackedEntryIdField: string | null | undefined = undefined;
  if ("libraryTrackedEntryId" in raw) {
    const lib = raw.libraryTrackedEntryId;
    if (lib === null) libraryTrackedEntryIdField = null;
    else if (typeof lib === "string") {
      const t = lib.trim();
      libraryTrackedEntryIdField = t.length > 0 ? t : null;
    }
  }

  const envelope: TranslateSuccessEnvelope = {
    ok: true,
    kind: raw.kind as TranslateSuccessEnvelope["kind"],
    recordId: typeof raw.recordId === "string" ? raw.recordId : undefined,
    sourceLang: String(raw.sourceLang ?? ""),
    targetLang: String(raw.targetLang ?? ""),
    isPrivate: raw.isPrivate === true,
    data: raw.data as object,
    fromCache: true,
    ...(waStr.length > 0 ? { wordAnalysisId: waStr } : {}),
    ...(libraryTrackedEntryIdField !== undefined
      ? { libraryTrackedEntryId: libraryTrackedEntryIdField }
      : {}),
  };
  return isTranslateSuccessEnvelope(envelope) ? envelope : null;
}

async function fetchHistoryItemByKindId(kind: string, id: string): Promise<boolean> {
  const k = kind.trim().toLowerCase();
  const rid = id.trim();
  if (!k || !rid) return false;

  const origin = await getApiOrigin();
  try {
    const res = await fetchExt(
      `${origin}/api/translate/history/${encodeURIComponent(k)}/${encodeURIComponent(rid)}`,
    );
    if (res.status === 401) {
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
      });
      return false;
    }
    if (!res.ok) {
      return false;
    }
    const raw = (await res.json()) as Record<string, unknown>;
    const selectionText =
      typeof raw.selectionText === "string" ? raw.selectionText : "";
    const envelope = envelopeFromHistoryDetailPayload(raw);
    if (envelope && raw.ok === true) {
      const done: TranslateUiState = {
        status: "done",
        source: "translate",
        envelope,
        selectionText,
        fromCache: true,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(envelope),
        extensionTranslateNavStack: [],
      });
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

function tabUrlPatterns(origin: string): string[] {
  const patterns = [`${origin}/*`];
  const alt = origin.includes("localhost")
    ? origin.replace("localhost", "127.0.0.1")
    : origin.includes("127.0.0.1")
      ? origin.replace("127.0.0.1", "localhost")
      : null;
  if (alt) patterns.push(`${alt}/*`);
  return patterns;
}

type PageTranslateBatchResult =
  | { ok: true; translations: string[] }
  | { ok: false; error: string };

async function translatePageBatchViaContentTab(
  origin: string,
  sentences: string[],
  targetLang?: string,
  sourceLang?: string | null,
  pageUrl?: string | null,
): Promise<PageTranslateBatchResult | null> {
  const tabs = await chrome.tabs.query({ url: tabUrlPatterns(origin) });
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    try {
      const r = (await chrome.tabs.sendMessage(tab.id, {
        type: "PAGE_TRANSLATE_FETCH",
        sentences,
        targetLang,
        sourceLang: sourceLang ?? undefined,
        pageUrl: pageUrl ?? undefined,
      })) as
        | { ok?: boolean; status?: number; json?: unknown; error?: string }
        | undefined;
      if (!r?.ok) continue;
      if (r.status === 401) {
        await chrome.storage.local.set({ extensionAuthenticated: false });
        return { ok: false, error: "unauthorized" };
      }
      const j = r.json as
        | { ok?: boolean; translations?: string[]; error?: string }
        | undefined;
      if (j?.ok && Array.isArray(j.translations)) {
        return { ok: true, translations: j.translations };
      }
      if (typeof j?.error === "string") {
        return { ok: false, error: j.error };
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function translatePageBatch(
  sentences: string[],
  pageUrl?: string | null,
  langOverride?: { targetLang?: string; sourceLang?: string | null },
): Promise<PageTranslateBatchResult> {
  const origin = await getApiOrigin();
  const snap = await chrome.storage.local.get("extensionSettingsPanelCache");
  const panel = snap.extensionSettingsPanelCache as
    | { sourceLanguage?: string | null; targetLanguage?: string }
    | undefined;
  const targetLang =
    typeof langOverride?.targetLang === "string" &&
    langOverride.targetLang.trim()
      ? langOverride.targetLang.trim()
      : typeof panel?.targetLanguage === "string" && panel.targetLanguage.trim()
        ? panel.targetLanguage.trim()
        : undefined;
  const sourceLang =
    langOverride && "sourceLang" in langOverride
      ? langOverride.sourceLang && String(langOverride.sourceLang).trim()
        ? String(langOverride.sourceLang).trim()
        : null
      : typeof panel?.sourceLanguage === "string" && panel.sourceLanguage.trim()
        ? panel.sourceLanguage.trim()
        : null;

  try {
    const res = await fetchExt(`${origin}/api/translate-page`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sentences,
        ...(targetLang ? { targetLang } : {}),
        ...(sourceLang ? { sourceLang } : {}),
        ...(pageUrl ? { pageUrl } : {}),
      }),
    });

    if (res.status === 401) {
      const via = await translatePageBatchViaContentTab(
        origin,
        sentences,
        targetLang,
        sourceLang,
        pageUrl,
      );
      if (via) return via;
      return { ok: false, error: "unauthorized" };
    }

    const json = (await res.json()) as {
      ok?: boolean;
      translations?: string[];
      error?: string;
    };
    if (json.ok && Array.isArray(json.translations)) {
      return { ok: true, translations: json.translations };
    }
    return {
      ok: false,
      error: typeof json.error === "string" ? json.error : `http_${res.status}`,
    };
  } catch (e) {
    const via = await translatePageBatchViaContentTab(
      origin,
      sentences,
      targetLang,
      sourceLang,
      pageUrl,
    );
    if (via) return via;
    return {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

/** Session sync with the content script of an open app tab (the SW may not send cookies). */
async function syncAuthViaContentTab(origin: string): Promise<void> {
  const tabs = await chrome.tabs.query({ url: tabUrlPatterns(origin) });
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    try {
      const r = (await chrome.tabs.sendMessage(tab.id, {
        type: "REQUEST_AUTH_SYNC",
      })) as { authenticated?: boolean } | undefined;
      if (r?.authenticated === true) return;
    } catch {
      continue;
    }
  }
}

/** Cache extension UI strings + locale for the side panel (GET /api/settings). */
async function syncSettingsFromServer(): Promise<void> {
  const configuredOrigin = await getApiOrigin();
  let resolvedOrigin = configuredOrigin;
  let data = await fetchSettings(configuredOrigin);

  if (!data?.ok) {
    const candidates = await discoverApiOriginCandidates(configuredOrigin);
    for (const candidate of candidates) {
      if (candidate === configuredOrigin) continue;
      const probed = await fetchSettings(candidate);
      if (probed?.ok) {
        resolvedOrigin = candidate;
        data = probed;
        await chrome.storage.local.set({ apiOrigin: candidate });
        break;
      }
    }
  }

  if (data?.ok) {
    await applySettingsPatch(data);
    if (data.authenticated === true) return;
  }

  await syncAuthViaContentTab(resolvedOrigin);
}

async function translateViaContentTab(
  origin: string,
  trimmed: string,
  refresh?: boolean,
  parentSentence?: string,
  drillDown?: boolean,
  requestId?: number,
): Promise<{
  ok: true;
  envelope: TranslateSuccessEnvelope;
  selectionText: string;
  parentSentence?: string;
  fromCache?: boolean;
} | null> {
  const rid = requestId ?? latestTranslateRequestId;
  if (await isTranslateRequestAbandoned(rid)) return null;
  const tabs = await chrome.tabs.query({ url: tabUrlPatterns(origin) });
  for (const tab of tabs) {
    if (await isTranslateRequestAbandoned(rid)) return null;
    if (tab.id === undefined) continue;
    try {
      const r = (await chrome.tabs.sendMessage(tab.id, {
        type: "TRANSLATE_FETCH",
        text: trimmed,
        refresh: refresh === true,
        parentSentence:
          typeof parentSentence === "string" && parentSentence.trim().length > 0
            ? parentSentence
            : undefined,
      })) as
        | {
            ok?: boolean;
            status?: number;
            json?: unknown;
            ndjsonText?: string;
          }
        | undefined;
      if (!r?.ok) continue;
      if (r.status === 401) {
        if (!(await isTranslateRequestAbandoned(rid))) {
          await chrome.storage.local.set({
            extensionAuthenticated: false,
            translateUi: { status: "logged_out" },
          });
        }
        return null;
      }
      if (typeof r.ndjsonText === "string") {
        const fakeRes = new Response(r.ndjsonText, {
          headers: { "Content-Type": "application/x-ndjson" },
        });
        const parsed = await consumeNdjsonTranslateResponse(fakeRes, rid);
        if (parsed && isTranslateSuccessEnvelope(parsed)) {
          return {
            ok: true,
            envelope: parsed,
            selectionText: trimmed,
            parentSentence,
            fromCache: parsed.fromCache === true,
          };
        }
        continue;
      }
      if (r.json === undefined) continue;
      const j = r.json;
      if (isTranslateSuccessEnvelope(j)) {
        return {
          ok: true,
          envelope: j,
          selectionText: trimmed,
          parentSentence,
          fromCache: j.fromCache === true,
        };
      }
    } catch {
      continue;
    }
  }
  return null;
}

const SIDE_PANEL_OPEN_TIMEOUT_MS = 4500;

/** Opening the panel can stall depending on the gesture / Chrome version; never block translation. */
async function openSidePanelBestEffort(context: {
  tabId?: number;
  windowId: number;
}): Promise<void> {
  const attempt = async (): Promise<void> => {
    try {
      if (typeof context.tabId === "number") {
        await chrome.sidePanel.open({ tabId: context.tabId });
        lf.info("bg", "Side panel opened (tab)", { tabId: context.tabId });
        return;
      }
      await chrome.sidePanel.open({ windowId: context.windowId });
      lf.info("bg", "Side panel opened (window)", { windowId: context.windowId });
    } catch (e) {
      lf.warn("bg", "Primary side panel open failed, trying the window", {
        error: String(e),
        windowId: context.windowId,
      });
      try {
        await chrome.sidePanel.open({ windowId: context.windowId });
        lf.info("bg", "Side panel opened with fallback", { windowId: context.windowId });
      } catch (fallbackErr) {
        lf.error("bg", "Side panel could not open (translation continues)", {
          birincil: String(e),
          yedek: String(fallbackErr),
        });
      }
    }
  };

  await Promise.race([
    attempt(),
    new Promise<void>((resolve) => {
      setTimeout(() => {
        lf.warn("bg", "Side panel open timed out — translation continues", {
          ms: SIDE_PANEL_OPEN_TIMEOUT_MS,
        });
        resolve();
      }, SIDE_PANEL_OPEN_TIMEOUT_MS);
    }),
  ]);
}

async function runTranslate(
  text: string,
  context: { tabId?: number; windowId: number },
  opts?: { refresh?: boolean; parentSentence?: string; drillDown?: boolean },
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  latestTranslateRequestId += 1;
  const requestId = latestTranslateRequestId;

  lf.info("bg", "Translation started", {
    tabId: context.tabId ?? null,
    windowId: context.windowId,
    selectionLength: trimmed.length,
    selectionPreview: lfPreview(trimmed, 120),
    yenile: opts?.refresh === true,
    parentSentence: opts?.parentSentence ? lfPreview(opts.parentSentence, 80) : null,
  });

  const loadingState: TranslateUiState = {
    status: "loading",
    sourceText: trimmed,
    ...(opts?.parentSentence?.trim()
      ? { parentSentence: opts.parentSentence.trim() }
      : {}),
  };
  const prevSnap = await chrome.storage.local.get([
    "translateUi",
    "extensionTranslateNavStack",
    "extensionSettingsPanelCache",
  ]);
  const prevUi = prevSnap.translateUi as TranslateUiState | undefined;
  const panelCacheEarly = prevSnap.extensionSettingsPanelCache as
    | { sourceLanguage?: string | null; targetLanguage?: string }
    | undefined;
  const tgtEarly =
    typeof panelCacheEarly?.targetLanguage === "string"
      ? panelCacheEarly.targetLanguage.trim()
      : "";
  const initialLoadingBadge = metaBadgeLoadingPlaceholder(
    panelCacheEarly?.sourceLanguage ?? null,
    tgtEarly.length > 0 ? tgtEarly : "en",
  );

  let nextStack: TranslateUiState[] | undefined;
  if (!opts?.refresh) {
    if (opts?.drillDown === true && prevUi?.status === "done") {
      const prevStack =
        (prevSnap.extensionTranslateNavStack as TranslateUiState[] | undefined) ??
        [];
      const copy = JSON.parse(JSON.stringify(prevUi)) as TranslateUiState;
      nextStack = [...prevStack, copy];
    } else if (!opts?.drillDown) {
      nextStack = [];
    }
  }

  const patch: Record<string, unknown> = {
    translateUi: loadingState,
    [EXTENSION_TRANSLATE_INFLIGHT_REQUEST_ID]: requestId,
    extensionPanelSurface: "translate",
    extensionLastMetaBadgeLabel: initialLoadingBadge,
    ...(opts?.refresh === true ? { extensionTranslateSkipDrillSlide: true as const } : {}),
  };
  if (nextStack !== undefined) {
    patch.extensionTranslateNavStack = nextStack;
  }
  if (skipIfTranslateSuperseded(requestId)) return;
  await chrome.storage.local.set(patch);
  if (opts?.refresh !== true) {
    await chrome.storage.local.remove("extensionTranslateSkipDrillSlide");
  }
  lf.info("bg", "UI: loading state saved", {
    surface: "translate",
  });

  void openSidePanelBestEffort(context);

  // Auth + UI strings; the cookie-less SW may report false — still try the request (401 → content tab bridge).
  await syncSettingsFromServer();
  if (skipIfTranslateSuperseded(requestId)) return;

  const settingsSnap = await chrome.storage.local.get("extensionSettingsPanelCache");
  const panelCacheAfterSync = settingsSnap.extensionSettingsPanelCache as
    | { sourceLanguage?: string | null; targetLanguage?: string }
    | undefined;
  const tgtAfter =
    typeof panelCacheAfterSync?.targetLanguage === "string"
      ? panelCacheAfterSync.targetLanguage.trim()
      : "";
  const afterSyncBadge = metaBadgeLoadingPlaceholder(
    panelCacheAfterSync?.sourceLanguage ?? null,
    tgtAfter.length > 0 ? tgtAfter : "en",
  );
  if (
    !skipIfTranslateSuperseded(requestId) &&
    afterSyncBadge !== initialLoadingBadge
  ) {
    await chrome.storage.local.set({ extensionLastMetaBadgeLabel: afterSyncBadge });
  }

  const origin = await getApiOrigin();
  if (skipIfTranslateSuperseded(requestId)) return;
  const url = `${origin}/api/translate`;

  lf.info("bg", "Settings synced — sending translation POST", {
    apiOrigin: origin,
    endpoint: "/api/translate",
  });

  try {
    const res = await fetchExt(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: NDJSON_ACCEPT,
      },
      body: JSON.stringify({
        text: trimmed,
        refresh: opts?.refresh === true,
        ...(opts?.parentSentence?.trim()
          ? { parentSentence: opts.parentSentence.trim() }
          : {}),
      }),
    });

    if (skipIfTranslateSuperseded(requestId)) return;

    lf.info("bg", "Translation HTTP response", {
      status: res.status,
      durumMetni: res.statusText,
    });

    if (res.status === 401) {
      lf.warn("bg", "401 Unauthorized — trying the bridge through an open app tab", {
        origin,
      });
      const via = await translateViaContentTab(
        origin,
        trimmed,
        opts?.refresh,
        opts?.parentSentence,
        opts?.drillDown,
        requestId,
      );
      if (skipIfTranslateSuperseded(requestId)) return;
      if (via) {
        const done: TranslateUiState = {
          status: "done",
          source: "translate",
          envelope: via.envelope,
          selectionText: via.selectionText,
          parentSentence: via.parentSentence,
          fromCache: via.fromCache,
        };
        if (skipIfTranslateSuperseded(requestId)) return;
        if (await discardDrillUiIfAbandoned(requestId, opts)) return;
        await chrome.storage.local.set({
          translateUi: done,
          extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(via.envelope),
          extensionAuthenticated: true,
          ...(opts?.drillDown === true && opts?.refresh !== true
            ? { extensionTranslateMainSlide: "forward" as const }
            : {}),
        });
        clearExtensionTranslateSkipDrillSlide();
        void fetchTranslateHistory();
        lf.info("bg", "Translation done (bridge)", {
          kind: via.envelope.kind,
          cached: via.fromCache === true,
          kaynakDil: via.envelope.sourceLang,
          hedefDil: via.envelope.targetLang,
        });
        return;
      }
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
      });
      clearExtensionTranslateSkipDrillSlide();
      lf.warn("bg", "Translation cancelled: no session and bridge failed", { origin });
      return;
    }

    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    const data = ct.includes("ndjson")
      ? await consumeNdjsonTranslateResponse(res, requestId)
      : ((await res.json()) as Record<string, unknown>);
    if (skipIfTranslateSuperseded(requestId)) return;

    if (data === undefined) {
      const err: TranslateUiState = {
        status: "error",
        message: "Could not read translation response.",
      };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({ translateUi: err });
      clearExtensionTranslateSkipDrillSlide();
      lf.warn("bg", "Translation response empty or unreadable", {});
      return;
    }

    if (typeof data._httpStatus === "number") {
      const status = data._httpStatus;
      const msg =
        typeof data.error === "string"
          ? data.error
          : status === 422
            ? "The selection could not be processed as a valid expression."
            : "Translation request failed.";
      const err: TranslateUiState = { status: "error", message: msg };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({ translateUi: err });
      clearExtensionTranslateSkipDrillSlide();
      lf.warn("bg", "Translation NDJSON error line", { status: status });
      return;
    }

    if (res.status === 422) {
      const msg =
        typeof data.error === "string"
          ? data.error
          : "The selection could not be processed as a valid expression.";
      const err: TranslateUiState = {
        status: "error",
        message: msg,
      };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({ translateUi: err });
      clearExtensionTranslateSkipDrillSlide();
      lf.warn("bg", "422 Validation — selection rejected", { message: lfPreview(msg, 200) });
      return;
    }

    if (isTranslateSuccessEnvelope(data)) {
      const done: TranslateUiState = {
        status: "done",
        source: "translate",
        envelope: data,
        selectionText: trimmed,
        parentSentence: opts?.parentSentence?.trim(),
        fromCache: data.fromCache === true,
      };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(data),
        extensionAuthenticated: true,
        ...(opts?.drillDown === true && opts?.refresh !== true
          ? { extensionTranslateMainSlide: "forward" as const }
          : {}),
      });
      clearExtensionTranslateSkipDrillSlide();
      void fetchTranslateHistory();
      lf.info("bg", "Translation done (multi-step response)", {
        kind: data.kind,
        cached: data.fromCache === true,
        kaynakDil: data.sourceLang,
        hedefDil: data.targetLang,
        recordId: data.recordId ?? null,
      });
    } else if (data.ok === true && isLearnerAnalysisJson(data.data)) {
      const done: TranslateUiState = {
        status: "done",
        source: "library",
        result: data.data,
        fromCache: data.fromCache === true,
      };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromLearner(data.data),
        extensionAuthenticated: true,
      });
      clearExtensionTranslateSkipDrillSlide();
      void fetchTranslateHistory();
      lf.info("bg", "Translation done (classic word analysis)", {
        cached: data.fromCache === true,
        hedefDil: data.data.targetLanguage,
      });
    } else {
      const err: TranslateUiState = {
        status: "error",
        message:
          typeof data.error === "string"
            ? data.error
            : "Could not load analysis.",
      };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({ translateUi: err });
      clearExtensionTranslateSkipDrillSlide();
      lf.warn("bg", "Unrecognized API body — error state written", {
        httpDurum: res.status,
        okAlan: data.ok,
        error:
          typeof data.error === "string" ? lfPreview(data.error, 160) : undefined,
      });
    }
  } catch (firstError) {
    lf.warn("bg", "Network / parse error — trying the bridge", {
      error: String(firstError),
      origin,
    });
    const via = await translateViaContentTab(
      origin,
      trimmed,
      opts?.refresh,
      opts?.parentSentence,
      opts?.drillDown,
      requestId,
    );
    if (skipIfTranslateSuperseded(requestId)) return;
    if (via) {
      const done: TranslateUiState = {
        status: "done",
        source: "translate",
        envelope: via.envelope,
        selectionText: via.selectionText,
        parentSentence: via.parentSentence,
        fromCache: via.fromCache,
      };
      if (skipIfTranslateSuperseded(requestId)) return;
      if (await discardDrillUiIfAbandoned(requestId, opts)) return;
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(via.envelope),
        extensionAuthenticated: true,
        ...(opts?.drillDown === true && opts?.refresh !== true
          ? { extensionTranslateMainSlide: "forward" as const }
          : {}),
      });
      clearExtensionTranslateSkipDrillSlide();
      void fetchTranslateHistory();
      lf.info("bg", "Translation done (bridge, after network error)", {
        kind: via.envelope.kind,
        cached: via.fromCache === true,
      });
      return;
    }
    const err: TranslateUiState = {
      status: "error",
      message:
        "Could not reach the server. Is Next.js running (npm run dev) and is the API URL correct?",
    };
    if (skipIfTranslateSuperseded(requestId)) return;
    if (await discardDrillUiIfAbandoned(requestId, opts)) return;
    await chrome.storage.local.set({ translateUi: err });
    clearExtensionTranslateSkipDrillSlide();
    lf.error("bg", "Translation failed: server unreachable", {
      error: String(firstError),
      origin,
    });
  }
}

/* ---------- Photo (screenshot) translate flow ---------- */

const EXTENSION_PHOTO_MODE = "extensionPhotoMode" as const;
const EXTENSION_PHOTO_CAPTURED_DATA_URL =
  "extensionPhotoCapturedDataUrl" as const;
/** Tab / window where photo mode is active; used to exit automatically on focus change. */
const EXTENSION_PHOTO_MODE_TAB_ID = "extensionPhotoModeTabId" as const;
const EXTENSION_PHOTO_MODE_WINDOW_ID = "extensionPhotoModeWindowId" as const;

async function clearPhotoModeStorage(): Promise<void> {
  await chrome.storage.local.remove([
    EXTENSION_PHOTO_MODE,
    EXTENSION_PHOTO_CAPTURED_DATA_URL,
    EXTENSION_PHOTO_MODE_TAB_ID,
    EXTENSION_PHOTO_MODE_WINDOW_ID,
  ]);
}

/**
 * Return the photo mode messages in extensionUi, or the English default.
 * Texts match DEFAULT_EXTENSION_UI in extension-ui.ts.
 */
async function getPhotoErrorLabels(): Promise<{
  noText: string;
  generic: string;
}> {
  const fallback = {
    noText:
      "No readable text found in the selected area. Try selecting a region that clearly contains text.",
    generic: "Photo translation failed. Please try again.",
  };
  try {
    const snap = await chrome.storage.local.get("extensionUi");
    const ui = snap.extensionUi as Record<string, string> | undefined;
    if (!ui || typeof ui !== "object") return fallback;
    return {
      noText:
        typeof ui.photoModeNoTextError === "string" &&
        ui.photoModeNoTextError.trim().length > 0
          ? ui.photoModeNoTextError
          : fallback.noText,
      generic:
        typeof ui.photoModeGenericError === "string" &&
        ui.photoModeGenericError.trim().length > 0
          ? ui.photoModeGenericError
          : fallback.generic,
    };
  } catch {
    return fallback;
  }
}

type PhotoBridgeResult =
  | {
      ok: true;
      envelope: TranslateSuccessEnvelope;
      fromCache?: boolean;
    }
  | {
      ok: false;
      status: number;
      code?: string;
      error?: string;
    };

async function translatePhotoViaContentTab(
  origin: string,
  imageDataUrl: string,
  requestId: number,
): Promise<PhotoBridgeResult | null> {
  if (await isTranslateRequestAbandoned(requestId)) return null;
  const tabs = await chrome.tabs.query({ url: tabUrlPatterns(origin) });
  for (const tab of tabs) {
    if (await isTranslateRequestAbandoned(requestId)) return null;
    if (tab.id === undefined) continue;
    try {
      const r = (await chrome.tabs.sendMessage(tab.id, {
        type: "TRANSLATE_PHOTO_FETCH",
        image: imageDataUrl,
      })) as
        | {
            ok?: boolean;
            status?: number;
            json?: unknown;
            ndjsonText?: string;
          }
        | undefined;
      if (!r?.ok) continue;
      if (r.status === 401) {
        await chrome.storage.local.set({
          extensionAuthenticated: false,
          translateUi: { status: "logged_out" },
        });
        return null;
      }
      if (r.status === 422) {
        const j = (r.json as Record<string, unknown> | undefined) ?? {};
        return {
          ok: false,
          status: 422,
          code: typeof j.code === "string" ? j.code : undefined,
          error: typeof j.error === "string" ? j.error : undefined,
        };
      }
      if (typeof r.ndjsonText === "string") {
        const fakeRes = new Response(r.ndjsonText, {
          headers: { "Content-Type": "application/x-ndjson" },
        });
        const parsed = await consumeNdjsonTranslateResponse(fakeRes, requestId);
        if (parsed && isTranslateSuccessEnvelope(parsed)) {
          return {
            ok: true,
            envelope: parsed,
            fromCache: parsed.fromCache === true,
          };
        }
        continue;
      }
      if (r.json === undefined) continue;
      const j = r.json;
      if (isTranslateSuccessEnvelope(j)) {
        return { ok: true, envelope: j, fromCache: j.fromCache === true };
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function runTranslatePhoto(
  imageDataUrl: string,
  context: { tabId?: number; windowId: number },
): Promise<void> {
  if (typeof imageDataUrl !== "string" || imageDataUrl.length < 32) return;

  latestTranslateRequestId += 1;
  const requestId = latestTranslateRequestId;

  lf.info("bg", "Photo translation started", {
    tabId: context.tabId ?? null,
    windowId: context.windowId,
    imageLength: imageDataUrl.length,
  });

  const loadingState: TranslateUiState = {
    status: "loading",
    sourceText: "",
  };

  const prevSnap = await chrome.storage.local.get([
    "extensionSettingsPanelCache",
  ]);
  const panelCache = prevSnap.extensionSettingsPanelCache as
    | { sourceLanguage?: string | null; targetLanguage?: string }
    | undefined;
  const tgt =
    typeof panelCache?.targetLanguage === "string"
      ? panelCache.targetLanguage.trim()
      : "";
  const initialLoadingBadge = metaBadgeLoadingPlaceholder(
    panelCache?.sourceLanguage ?? null,
    tgt.length > 0 ? tgt : "en",
  );

  await chrome.storage.local.set({
    translateUi: loadingState,
    [EXTENSION_TRANSLATE_INFLIGHT_REQUEST_ID]: requestId,
    extensionPanelSurface: "translate",
    extensionLastMetaBadgeLabel: initialLoadingBadge,
    extensionTranslateNavStack: [],
    [EXTENSION_PHOTO_MODE]: "captured",
    [EXTENSION_PHOTO_CAPTURED_DATA_URL]: imageDataUrl,
  });
  await chrome.storage.local.remove("extensionTranslateSkipDrillSlide");

  void openSidePanelBestEffort(context);

  await syncSettingsFromServer();
  if (skipIfTranslateSuperseded(requestId)) return;

  const origin = await getApiOrigin();
  const url = `${origin}/api/translate-photo`;

  lf.info("bg", "Photo translation POST", {
    apiOrigin: origin,
    endpoint: "/api/translate-photo",
  });

  try {
    const res = await fetchExt(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: NDJSON_ACCEPT,
      },
      body: JSON.stringify({ image: imageDataUrl }),
    });

    if (skipIfTranslateSuperseded(requestId)) return;

    lf.info("bg", "Photo translation HTTP response", {
      status: res.status,
      durumMetni: res.statusText,
    });

    if (res.status === 401) {
      lf.warn("bg", "Photo 401 — trying the bridge", { origin });
      const via = await translatePhotoViaContentTab(
        origin,
        imageDataUrl,
        requestId,
      );
      if (skipIfTranslateSuperseded(requestId)) return;
      if (via && via.ok === true) {
        const done: TranslateUiState = {
          status: "done",
          source: "translate",
          envelope: via.envelope,
          selectionText: via.envelope.extractedText ?? "",
          fromCache: via.fromCache,
        };
        await chrome.storage.local.set({
          translateUi: done,
          extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(via.envelope),
          extensionAuthenticated: true,
        });
        await clearPhotoModeStorage();
        void fetchTranslateHistory();
        return;
      }
      if (via && via.ok === false && via.status === 422) {
        const labels = await getPhotoErrorLabels();
        const msg =
          via.code === "no_text_in_image" ? labels.noText : labels.noText;
        await chrome.storage.local.set({
          translateUi: { status: "error", message: msg } as TranslateUiState,
        });
        await clearPhotoModeStorage();
        return;
      }
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
      });
      await clearPhotoModeStorage();
      return;
    }

    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    const data = ct.includes("ndjson")
      ? await consumeNdjsonTranslateResponse(res, requestId)
      : ((await res.json()) as Record<string, unknown>);
    if (skipIfTranslateSuperseded(requestId)) return;

    if (data === undefined) {
      const err: TranslateUiState = {
        status: "error",
        message: "Could not read photo translation response.",
      };
      await chrome.storage.local.set({ translateUi: err });
      await clearPhotoModeStorage();
      return;
    }

    if (typeof data._httpStatus === "number") {
      const status = data._httpStatus;
      const labels = await getPhotoErrorLabels();
      const code = typeof data.code === "string" ? data.code : null;
      const isNoText = code === "no_text_in_image" || status === 422;
      const msg = isNoText
        ? labels.noText
        : typeof data.error === "string"
          ? data.error
          : labels.generic;
      const err: TranslateUiState = { status: "error", message: msg };
      await chrome.storage.local.set({ translateUi: err });
      await clearPhotoModeStorage();
      lf.warn("bg", "Photo NDJSON error line", { status: status, code });
      return;
    }

    if (res.status === 422) {
      const labels = await getPhotoErrorLabels();
      const code = typeof data.code === "string" ? data.code : null;
      const msg =
        code === "no_text_in_image"
          ? labels.noText
          : typeof data.error === "string"
            ? data.error
            : labels.noText;
      const err: TranslateUiState = { status: "error", message: msg };
      await chrome.storage.local.set({ translateUi: err });
      await clearPhotoModeStorage();
      lf.warn("bg", "Photo 422 — no text could be extracted", { code });
      return;
    }

    if (isTranslateSuccessEnvelope(data)) {
      const done: TranslateUiState = {
        status: "done",
        source: "translate",
        envelope: data,
        selectionText: data.extractedText ?? "",
        fromCache: data.fromCache === true,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(data),
        extensionAuthenticated: true,
      });
      await clearPhotoModeStorage();
      void fetchTranslateHistory();
      lf.info("bg", "Photo translation done", {
        kind: data.kind,
        kaynakDil: data.sourceLang,
        hedefDil: data.targetLang,
        extractedLength: (data.extractedText ?? "").length,
      });
      return;
    }

    const labels = await getPhotoErrorLabels();
    const code = typeof data.code === "string" ? data.code : null;
    const err: TranslateUiState = {
      status: "error",
      message:
        code === "no_text_in_image"
          ? labels.noText
          : typeof data.error === "string"
            ? data.error
            : labels.generic,
    };
    await chrome.storage.local.set({ translateUi: err });
    await clearPhotoModeStorage();
  } catch (firstError) {
    lf.warn("bg", "Photo translation network error — trying the bridge", {
      error: String(firstError),
      origin,
    });
    const via = await translatePhotoViaContentTab(
      origin,
      imageDataUrl,
      requestId,
    );
    if (skipIfTranslateSuperseded(requestId)) return;
    if (via && via.ok === true) {
      const done: TranslateUiState = {
        status: "done",
        source: "translate",
        envelope: via.envelope,
        selectionText: via.envelope.extractedText ?? "",
        fromCache: via.fromCache,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(via.envelope),
        extensionAuthenticated: true,
      });
      await clearPhotoModeStorage();
      void fetchTranslateHistory();
      return;
    }
    if (via && via.ok === false && via.status === 422) {
      const labels = await getPhotoErrorLabels();
      await chrome.storage.local.set({
        translateUi: {
          status: "error",
          message: labels.noText,
        } as TranslateUiState,
      });
      await clearPhotoModeStorage();
      return;
    }
    const err: TranslateUiState = {
      status: "error",
      message:
        "Could not reach the server. Is Next.js running (npm run dev) and is the API URL correct?",
    };
    await chrome.storage.local.set({ translateUi: err });
    await clearPhotoModeStorage();
  }
}

async function getActiveTabContext(): Promise<{
  tabId?: number;
  windowId: number;
} | null> {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  let windowId: number | undefined = tab?.windowId;
  if (windowId === undefined) {
    const w = await chrome.windows.getCurrent();
    windowId = w.id;
  }
  if (windowId === undefined) return null;
  return { tabId: tab?.id, windowId };
}

async function getPhotoModeOwner(): Promise<{
  tabId: number | null;
  windowId: number | null;
  mode: unknown;
}> {
  const snap = await chrome.storage.local.get([
    EXTENSION_PHOTO_MODE,
    EXTENSION_PHOTO_MODE_TAB_ID,
    EXTENSION_PHOTO_MODE_WINDOW_ID,
  ]);
  return {
    tabId:
      typeof snap[EXTENSION_PHOTO_MODE_TAB_ID] === "number"
        ? (snap[EXTENSION_PHOTO_MODE_TAB_ID] as number)
        : null,
    windowId:
      typeof snap[EXTENSION_PHOTO_MODE_WINDOW_ID] === "number"
        ? (snap[EXTENSION_PHOTO_MODE_WINDOW_ID] as number)
        : null,
    mode: snap[EXTENSION_PHOTO_MODE],
  };
}

async function enterPhotoMode(): Promise<{ ok: boolean; error?: string }> {
  const ctx = await getActiveTabContext();
  if (!ctx) return { ok: false, error: "no_window" };
  if (ctx.tabId === undefined) return { ok: false, error: "no_tab" };

  await chrome.storage.local.set({
    [EXTENSION_PHOTO_MODE]: "prompt",
    [EXTENSION_PHOTO_MODE_TAB_ID]: ctx.tabId,
    [EXTENSION_PHOTO_MODE_WINDOW_ID]: ctx.windowId,
  });
  await chrome.storage.local.remove(EXTENSION_PHOTO_CAPTURED_DATA_URL);

  void openSidePanelBestEffort(ctx);

  try {
    await chrome.tabs.sendMessage(ctx.tabId, { type: "START_PHOTO_SELECT" });
    lf.info("bg", "Foto modu — content script'e START_PHOTO_SELECT iletildi", {
      tabId: ctx.tabId,
    });
    return { ok: true };
  } catch (e) {
    lf.error("bg", "Photo mode — START_PHOTO_SELECT failed", {
      error: String(e),
      tabId: ctx.tabId,
    });
    await clearPhotoModeStorage();
    return { ok: false, error: "content_script_unreachable" };
  }
}

async function exitPhotoMode(): Promise<void> {
  /* Send CANCEL to the tab where photo mode was opened, not the active tab. */
  const owner = await getPhotoModeOwner();
  await clearPhotoModeStorage();
  const ownerTabId = owner.tabId;
  if (typeof ownerTabId === "number") {
    try {
      await chrome.tabs.sendMessage(ownerTabId, { type: "CANCEL_PHOTO_SELECT" });
    } catch {
      /* tab may have been closed */
    }
  }
}

/** Close photo mode when the active tab changes. */
chrome.tabs.onActivated.addListener(async (info) => {
  const owner = await getPhotoModeOwner();
  if (owner.mode !== "prompt" && owner.mode !== "captured") return;
  if (owner.tabId === null) return;
  if (info.tabId === owner.tabId) return;
  lf.info("bg", "Photo mode — tab changed, closing", {
    eskiTab: owner.tabId,
    yeniTab: info.tabId,
  });
  await exitPhotoMode();
});

/** Close photo mode when window focus changes (windowId === NONE: all windows blurred). */
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  const owner = await getPhotoModeOwner();
  if (owner.mode !== "prompt" && owner.mode !== "captured") return;
  if (owner.windowId === null) return;
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    /* all windows blurred (user switched apps) — wait silently,
     * so they can continue when they return to the same window. */
    return;
  }
  if (windowId === owner.windowId) return;
  lf.info("bg", "Photo mode — window changed, closing", {
    eskiWindow: owner.windowId,
    yeniWindow: windowId,
  });
  await exitPhotoMode();
});

/** Clear storage if the photo mode tab is closed. */
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const owner = await getPhotoModeOwner();
  if (owner.mode !== "prompt" && owner.mode !== "captured") return;
  if (owner.tabId !== tabId) return;
  lf.info("bg", "Photo mode — tab closed, clearing storage", {
    tabId,
  });
  await clearPhotoModeStorage();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "ENTER_PHOTO_MODE") {
    void (async () => {
      const r = await enterPhotoMode();
      sendResponse(r);
    })();
    return true;
  }
  if (message?.type === "EXIT_PHOTO_MODE") {
    void (async () => {
      await exitPhotoMode();
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "CAPTURE_VISIBLE_TAB_FOR_CROP") {
    void (async () => {
      try {
        let windowId: number | undefined = sender.tab?.windowId;
        if (windowId === undefined) {
          const w = await chrome.windows.getCurrent();
          windowId = w.id;
        }
        if (windowId === undefined) {
          sendResponse({ ok: false, error: "no_window" });
          return;
        }
        lf.info("bg", "Calling captureVisibleTab", {
          windowId,
          tabId: sender.tab?.id ?? null,
          tabUrl: sender.tab?.url ?? null,
        });
        let dataUrl: string;
        try {
          dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
            format: "png",
          });
        } catch (err) {
          /* Sometimes (side panel was the last interaction) an activeTab restriction
           * or permission error occurs; log details and bubble the error. */
          const msg = err instanceof Error ? err.message : String(err);
          const lastErr = chrome.runtime.lastError?.message;
          lf.error("bg", "captureVisibleTab threw", {
            error: msg,
            lastError: lastErr ?? null,
            windowId,
          });
          sendResponse({
            ok: false,
            error: `captureVisibleTab_threw: ${lastErr ?? msg}`,
          });
          return;
        }
        if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image")) {
          lf.warn("bg", "captureVisibleTab unexpected output", {
            dataUrlTipi: typeof dataUrl,
            start:
              typeof dataUrl === "string" ? dataUrl.slice(0, 32) : null,
          });
          sendResponse({
            ok: false,
            error: "empty_or_invalid_dataurl_from_captureVisibleTab",
          });
          return;
        }
        lf.info("bg", "captureVisibleTab succeeded", {
          dataUrlUzunluk: dataUrl.length,
        });
        sendResponse({ ok: true, dataUrl });
      } catch (e) {
        lf.error("bg", "CAPTURE_VISIBLE_TAB_FOR_CROP handler error", {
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
  if (
    message?.type === "PHOTO_CAPTURE_RESULT" &&
    typeof message.dataUrl === "string"
  ) {
    void (async () => {
      const tabId = sender.tab?.id;
      let windowId = sender.tab?.windowId;
      if (windowId === undefined) {
        const w = await chrome.windows.getCurrent();
        windowId = w.id;
      }
      if (windowId === undefined) {
        sendResponse({ ok: false, error: "no_window" });
        return;
      }
      void runTranslatePhoto(message.dataUrl, { tabId, windowId });
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "PHOTO_CAPTURE_ERROR") {
    void (async () => {
      await clearPhotoModeStorage();
      const errMsg =
        typeof message.error === "string" && message.error.length > 0
          ? `Photo capture failed: ${message.error}`
          : "Photo capture failed.";
      await chrome.storage.local.set({
        translateUi: { status: "error", message: errMsg },
      });
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "TRANSLATE_NAV_BACK") {
    void (async () => {
      const snap = await chrome.storage.local.get([
        "extensionTranslateNavStack",
        "translateUi",
        EXTENSION_TRANSLATE_INFLIGHT_REQUEST_ID,
        EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS,
      ]);
      const stack =
        (snap.extensionTranslateNavStack as TranslateUiState[] | undefined) ?? [];
      if (stack.length === 0) {
        sendResponse({ ok: false });
        return;
      }
      const outgoingUi = snap.translateUi as TranslateUiState | undefined;
      const outgoingSnapshot =
        outgoingUi !== undefined
          ? (JSON.parse(JSON.stringify(outgoingUi)) as TranslateUiState)
          : undefined;
      const restored = stack[stack.length - 1]!;
      const nextStack = stack.slice(0, -1);
      const badge = metaBadgeFromDoneUi(restored);
      const inflightRaw = snap[EXTENSION_TRANSLATE_INFLIGHT_REQUEST_ID];
      const inflightId =
        typeof inflightRaw === "number" && Number.isFinite(inflightRaw)
          ? inflightRaw
          : undefined;
      let abandonedPatch: Record<string, unknown> = {};
      if (outgoingUi?.status === "loading" && inflightId !== undefined) {
        const prevAb =
          (snap[EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS] as number[] | undefined) ?? [];
        if (!prevAb.includes(inflightId)) {
          abandonedPatch = {
            [EXTENSION_TRANSLATE_ABANDONED_REQUEST_IDS]: [...prevAb, inflightId].slice(
              -32,
            ),
          };
        }
      }
      await chrome.storage.local.set({
        translateUi: restored,
        extensionTranslateNavStack: nextStack,
        ...(badge ? { extensionLastMetaBadgeLabel: badge } : {}),
        extensionPanelSurface: "translate",
        extensionTranslateMainSlide: "back" as const,
        ...(outgoingSnapshot ? { extensionTranslateNavBackOutgoing: outgoingSnapshot } : {}),
        ...abandonedPatch,
      });
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "FETCH_LIBRARY_RECENT") {
    void fetchTranslateHistory().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (
    message?.type === "FETCH_HISTORY_ITEM" &&
    typeof message.kind === "string" &&
    typeof message.id === "string"
  ) {
    void fetchHistoryItemByKindId(message.kind, message.id).then((success) =>
      sendResponse({ ok: success }),
    );
    return true;
  }
  if (message?.type === "TRANSLATE" && typeof message.text === "string") {
    void (async () => {
      const tabId = sender.tab?.id;
      let windowId = sender.tab?.windowId;
      lf.info("bg", "Message received: TRANSLATE", {
        tabId: tabId ?? null,
        windowId: windowId ?? null,
        sender: sender.tab?.url ? lfPreview(sender.tab.url, 100) : null,
      });
      if (windowId === undefined) {
        const w = await chrome.windows.getCurrent();
        windowId = w.id;
        lf.info("bg", "No windowId — resolved with getCurrent", {
          windowId: windowId ?? null,
        });
      }
      if (windowId === undefined) {
        lf.error("bg", "TRANSLATE cancelled: no window id", {});
        sendResponse({ ok: false, error: "no_window" });
        return;
      }
      await runTranslate(
        message.text,
        {
          tabId,
          windowId,
        },
        {
          refresh: message.refresh === true,
          drillDown: message.drillDown === true,
          parentSentence:
            typeof message.parentSentence === "string"
              ? message.parentSentence
              : undefined,
        },
      );
      lf.info("bg", "TRANSLATE handled (runTranslate finished)", {
        tabId: tabId ?? null,
      });
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "REQUEST_AUTH_REFRESH") {
    void syncSettingsFromServer().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === "RESYNC_EXTENSION") {
    void (async () => {
      try {
        await fullExtensionResync();
        sendResponse({ ok: true });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }
  if (
    message?.type === "PAGE_TRANSLATE_BATCH" &&
    Array.isArray(message.sentences)
  ) {
    void (async () => {
      const sentences = (message.sentences as unknown[])
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter(Boolean);
      if (sentences.length === 0) {
        sendResponse({ ok: false, error: "empty" });
        return;
      }
      const pageUrl =
        typeof message.pageUrl === "string" && message.pageUrl.trim()
          ? message.pageUrl.trim()
          : null;
      const langOverride: { targetLang?: string; sourceLang?: string | null } =
        {};
      if (
        typeof message.targetLang === "string" &&
        message.targetLang.trim()
      ) {
        langOverride.targetLang = message.targetLang.trim();
      }
      if (typeof message.sourceLang === "string") {
        langOverride.sourceLang = message.sourceLang.trim() || null;
      }
      const result = await translatePageBatch(
        sentences,
        pageUrl,
        Object.keys(langOverride).length > 0 ? langOverride : undefined,
      );
      if (!result.ok) {
        const fromYt =
          typeof pageUrl === "string" && pageUrl.includes("youtube.com");
        if (fromYt) {
          console.warn("[youtube_subs] translate-page batch failed", {
            error: result.error,
            count: sentences.length,
            targetLang: langOverride.targetLang,
            sourceLang: langOverride.sourceLang,
          });
          lf.warn("bg", "[youtube_subs] translate-page batch failed", {
            error: result.error,
            count: sentences.length,
          });
        }
      }
      sendResponse(result);
    })();
    return true;
  }
  if (message?.type === "YOUTUBE_SUBS_CACHE") {
    void (async () => {
      const origin = await getApiOrigin();
      const op = message.op === "upsert" ? "upsert" : "lookup";
      const body = {
        op,
        videoId: typeof message.videoId === "string" ? message.videoId : "",
        sourceTrackKey:
          typeof message.sourceTrackKey === "string"
            ? message.sourceTrackKey
            : "",
        sourceTrackLang:
          typeof message.sourceTrackLang === "string"
            ? message.sourceTrackLang
            : "",
        mainMode: message.mainMode,
        mainLang: message.mainLang,
        secondaryMode: message.secondaryMode,
        secondaryLang: message.secondaryLang ?? "",
        sourceCues: Array.isArray(message.sourceCues)
          ? message.sourceCues
          : undefined,
        sourceCuesHash:
          typeof message.sourceCuesHash === "string"
            ? message.sourceCuesHash
            : undefined,
        cues: Array.isArray(message.cues) ? message.cues : undefined,
      };
      try {
        const res = await fetchExt(`${origin}/api/translate-youtube-subs`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          console.warn("[youtube_subs] cache unauthorized", { op });
          sendResponse({ ok: false, error: "unauthorized", hit: false });
          return;
        }
        const json = (await res.json()) as {
          ok?: boolean;
          hit?: boolean;
          sourceCuesHash?: string;
          cues?: unknown;
          error?: string;
          saved?: boolean;
        };
        if (op === "lookup") {
          const hit = json.ok === true && json.hit === true;
          console.info(
            `[youtube_subs] cache ${hit ? "HIT" : "MISS"} video_id=${body.videoId}`,
          );
          lf.info(
            "bg",
            `[youtube_subs] cache ${hit ? "HIT" : "MISS"} video_id=${body.videoId}`,
            {
              track: body.sourceTrackKey,
              mainMode: body.mainMode,
              secondaryMode: body.secondaryMode,
            },
          );
          sendResponse({
            ok: json.ok === true,
            hit,
            sourceCuesHash: json.sourceCuesHash,
            cues: json.cues,
            error: json.error,
          });
          return;
        }
        sendResponse({
          ok: json.ok === true,
          saved: json.saved === true,
          sourceCuesHash: json.sourceCuesHash,
          error: json.error,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.warn("[youtube_subs] cache request failed", { op, error: msg });
        lf.warn("bg", "[youtube_subs] cache request failed", { error: msg, op });
        sendResponse({ ok: false, error: msg, hit: false });
      }
    })();
    return true;
  }
  if (message?.type === "YOUTUBE_SUBS_LOG") {
    const level =
      message.level === "error"
        ? "error"
        : message.level === "info"
          ? "info"
          : "warn";
    const event =
      typeof message.event === "string" ? message.event : "event";
    const detail =
      message.detail && typeof message.detail === "object"
        ? (message.detail as Record<string, unknown>)
        : undefined;
    const line = `[youtube_subs] ${event}`;
    if (level === "error") {
      console.error(line, detail ?? {});
      lf.error("bg", line, detail);
    } else if (level === "info") {
      console.info(line, detail ?? {});
      lf.info("bg", line, detail);
    } else {
      console.warn(line, detail ?? {});
      lf.warn("bg", line, detail);
    }
    sendResponse({ ok: true });
    return true;
  }
  if (
    message?.type === "YOUTUBE_INNERTUBE_PLAYER" &&
    typeof message.videoId === "string" &&
    message.videoId.trim()
  ) {
    void (async () => {
      const videoId = message.videoId.trim();
      const apiKey =
        typeof message.apiKey === "string" && message.apiKey.trim()
          ? message.apiKey.trim()
          : "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
      const endpoint = `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}&prettyPrint=false`;
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-YouTube-Client-Name": "3",
            "X-YouTube-Client-Version": "20.10.38",
            "User-Agent":
              "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: "ANDROID",
                clientVersion: "20.10.38",
                hl: "en",
                gl: "US",
              },
            },
            videoId,
          }),
        });
        const text = await res.text();
        if (!res.ok) {
          console.warn("[youtube_subs] innertube bg http", {
            status: res.status,
            body: text.slice(0, 180),
            videoId,
          });
          lf.warn("bg", "[youtube_subs] innertube bg http", {
            status: res.status,
            videoId,
          });
          sendResponse({
            ok: false,
            error: `innertube_http_${res.status}`,
          });
          return;
        }
        const player = JSON.parse(text) as unknown;
        console.info("[youtube_subs] innertube bg ok", { videoId });
        lf.info("bg", "[youtube_subs] innertube bg ok", { videoId });
        sendResponse({ ok: true, player });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[youtube_subs] innertube bg error", { videoId, msg });
        lf.error("bg", "[youtube_subs] innertube bg error", {
          videoId,
          error: msg,
        });
        sendResponse({ ok: false, error: msg });
      }
    })();
    return true;
  }
  if (
    message?.type === "YOUTUBE_TIMEDTEXT_FETCH" &&
    typeof message.url === "string" &&
    message.url.trim()
  ) {
    void (async () => {
      const url = message.url.trim();
      try {
        const res = await fetch(url, {
          credentials: "omit",
          headers: {
            "User-Agent":
              "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
          },
        });
        const body = await res.text();
        console.info("[youtube_subs] timedtext bg fetch", {
          status: res.status,
          bodyLen: body.length,
          url: url.slice(0, 120),
        });
        lf.info("bg", "[youtube_subs] timedtext bg fetch", {
          status: res.status,
          bodyLen: body.length,
        });
        sendResponse({ ok: true, status: res.status, body });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[youtube_subs] timedtext bg error", {
          msg,
          url: url.slice(0, 120),
        });
        lf.error("bg", "[youtube_subs] timedtext bg error", { error: msg });
        sendResponse({ ok: false, error: msg });
      }
    })();
    return true;
  }
  return undefined;
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "youtube-subtitles") {
    void (async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab?.id) {
        lf.warn("bg", "Shortcut: no active tab (youtube-subtitles)", {
          komut: command,
        });
        return;
      }
      lf.info("bg", "Shortcut: YouTube subtitles (youtube-subtitles)", {
        tabId: tab.id,
      });
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: "START_YOUTUBE_SUBTITLES",
        });
      } catch (e) {
        lf.warn("bg", "YouTube subtitles: no content script", {
          error: String(e),
          tabId: tab.id,
        });
      }
    })();
    return;
  }
  if (command === "translate-page") {
    void (async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab?.id || tab.windowId === undefined) {
        lf.warn("bg", "Shortcut: no active tab (translate-page)", {
          komut: command,
        });
        return;
      }
      lf.info("bg", "Shortcut: page translation (translate-page)", {
        tabId: tab.id,
      });
      await openSidePanelBestEffort({
        tabId: tab.id,
        windowId: tab.windowId,
      });
      await chrome.storage.local.set({
        extensionPanelSurface: "translate",
      });
      try {
        await chrome.tabs.sendMessage(tab.id, { type: "START_PAGE_TRANSLATE" });
      } catch (e) {
        lf.warn("bg", "Page translation: no content script", {
          error: String(e),
          tabId: tab.id,
        });
      }
    })();
    return;
  }
  if (command !== "translate-selection") return;
  void (async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id || tab.windowId === undefined) {
      lf.warn("bg", "Shortcut: no active tab or window", { command: command });
      return;
    }

    lf.info("bg", "Shortcut: requesting selection (translate-selection)", {
      tabId: tab.id,
    });

    chrome.tabs.sendMessage(
      tab.id,
      { type: "REQUEST_SELECTION" },
      (resp: { text?: string | null } | undefined) => {
        if (chrome.runtime.lastError) {
          lf.warn("bg", "Shortcut: content script unreachable", {
            sebep: chrome.runtime.lastError.message,
            tabId: tab.id,
          });
          return;
        }
        const text = resp?.text;
        if (text && tab.windowId !== undefined) {
          void runTranslate(text, {
            tabId: tab.id,
            windowId: tab.windowId,
          });
        } else {
          lf.info("bg", "Shortcut: empty selection — translation not started", {
            tabId: tab.id,
          });
        }
      },
    );
  })();
});

export {};
