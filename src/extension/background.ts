import { DEFAULT_APP_ORIGIN } from "./config";

/** API `data` ile uyumlu (src/lib/learner-analysis.ts) */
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
  sourcePronunciation: string;
  examples: { source: string; target: string }[];
};

type TranslateUiState =
  | { status: "idle" }
  | { status: "logged_out" }
  | { status: "loading"; sourceText: string }
  | { status: "done"; result: LearnerAnalysisJson; fromCache?: boolean }
  | { status: "error"; message: string };

const fetchExt = (url: string, init?: RequestInit) =>
  fetch(url, { ...init, credentials: "include" });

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
};

async function applySettingsPatch(data: SettingsGetResponse): Promise<void> {
  if (!data.ok) return;
  const authenticated = data.authenticated === true;
  const patch: Record<string, unknown> = {
    extensionAuthenticated: authenticated,
  };
  if (data.extensionUi && typeof data.extensionUi === "object") {
    patch.extensionUi = data.extensionUi;
    patch.extensionUiLang = data.targetLanguage ?? "en";
  }
  await chrome.storage.local.set(patch);

  if (authenticated) {
    const prev = await chrome.storage.local.get("translateUi");
    const ui = prev.translateUi as TranslateUiState | undefined;
    if (ui?.status === "logged_out") {
      await chrome.storage.local.set({ translateUi: { status: "idle" } });
    }
    void fetchLibraryRecent();
  }
}

type LibraryRecentItem = {
  id: string;
  wordAnalysisId: string;
  term: string;
  gloss: string;
  sourceLang: string;
};

function metaBadgeFromAnalysis(r: LearnerAnalysisJson): string {
  return `${r.sourceLanguageName} → ${r.targetLanguageName}`;
}

type LibraryEntryCacheMap = Record<string, LearnerAnalysisJson>;

async function fetchLibraryEntryAnalysis(
  origin: string,
  trackedId: string,
): Promise<"unauthorized" | LearnerAnalysisJson | null> {
  try {
    const res = await fetchExt(
      `${origin}/api/library/entries/${encodeURIComponent(trackedId)}`,
    );
    if (res.status === 401) return "unauthorized";
    const data = (await res.json()) as {
      ok?: boolean;
      data?: { analysis?: LearnerAnalysisJson };
    };
    if (data.ok && data.data?.analysis) return data.data.analysis;
    return null;
  } catch {
    return null;
  }
}

async function prefetchLibraryEntryCache(
  origin: string,
  items: LibraryRecentItem[],
): Promise<void> {
  if (items.length === 0) {
    await chrome.storage.local.set({ extensionLibraryEntryCache: {} });
    return;
  }

  const prev = (await chrome.storage.local.get("extensionLibraryEntryCache"))
    .extensionLibraryEntryCache as LibraryEntryCacheMap | undefined;
  const next: LibraryEntryCacheMap = {};
  const misses: string[] = [];

  for (const item of items) {
    if (prev && prev[item.id]) {
      next[item.id] = prev[item.id];
    } else {
      misses.push(item.id);
    }
  }

  if (misses.length === 0) {
    await chrome.storage.local.set({ extensionLibraryEntryCache: next });
    return;
  }

  const resolved = await Promise.all(
    misses.map(async (id) => ({
      id,
      analysis: await fetchLibraryEntryAnalysis(origin, id),
    })),
  );

  for (const row of resolved) {
    if (row.analysis === "unauthorized") {
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
        extensionLibraryEntryCache: {},
      });
      return;
    }
    if (row.analysis) {
      next[row.id] = row.analysis;
    }
  }

  await chrome.storage.local.set({ extensionLibraryEntryCache: next });
}

async function fetchLibraryRecent(): Promise<void> {
  const { extensionAuthenticated } = await chrome.storage.local.get(
    "extensionAuthenticated",
  );
  if (extensionAuthenticated !== true) {
    await chrome.storage.local.set({
      extensionLibraryRecent: {
        items: [] as LibraryRecentItem[],
        loading: false,
        fetchedAt: Date.now(),
      },
      extensionLibraryEntryCache: {},
    });
    return;
  }

  const prev = (await chrome.storage.local.get("extensionLibraryRecent"))
    .extensionLibraryRecent as
    | { items?: LibraryRecentItem[]; fetchedAt?: number }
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
    const res = await fetchExt(
      `${origin}/api/library/entries?sort=newest&limit=10&status=all&sourceLang=all`,
    );
    if (res.status === 401) {
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
        extensionLibraryRecent: {
          items: [],
          loading: false,
          fetchedAt: Date.now(),
        },
        extensionLibraryEntryCache: {},
      });
      return;
    }
    const data = (await res.json()) as {
      ok?: boolean;
      data?: { items?: LibraryRecentItem[] };
    };
    if (data.ok && data.data?.items) {
      const items = data.data.items.map((item) => ({
        id: String(item.id),
        wordAnalysisId: String(item.wordAnalysisId),
        term: item.term,
        gloss: item.gloss,
        sourceLang: item.sourceLang,
      }));
      await chrome.storage.local.set({
        extensionLibraryRecent: {
          items,
          loading: false,
          fetchedAt: Date.now(),
        },
      });
      void prefetchLibraryEntryCache(origin, items);
    } else {
      await chrome.storage.local.set({
        extensionLibraryRecent: {
          items: [],
          loading: false,
          errorMessage: "bad_response",
          fetchedAt: Date.now(),
        },
        extensionLibraryEntryCache: {},
      });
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
  }
}

async function fetchLibraryEntryById(trackedId: string): Promise<void> {
  const cached = (await chrome.storage.local.get("extensionLibraryEntryCache"))
    .extensionLibraryEntryCache as LibraryEntryCacheMap | undefined;
  const fast = cached?.[trackedId];
  if (fast) {
    const done: TranslateUiState = {
      status: "done",
      result: fast,
      fromCache: true,
    };
    await chrome.storage.local.set({
      translateUi: done,
      extensionLastMetaBadgeLabel: metaBadgeFromAnalysis(fast),
    });
    return;
  }

  const origin = await getApiOrigin();
  const analysis = await fetchLibraryEntryAnalysis(origin, trackedId);
  if (analysis === "unauthorized") {
    await chrome.storage.local.set({
      extensionAuthenticated: false,
      translateUi: { status: "logged_out" },
      extensionLibraryEntryCache: {},
    });
    return;
  }
  if (analysis) {
    const done: TranslateUiState = {
      status: "done",
      result: analysis,
      fromCache: true,
    };
    const nextCache: LibraryEntryCacheMap = {
      ...(cached ?? {}),
      [trackedId]: analysis,
    };
    await chrome.storage.local.set({
      translateUi: done,
      extensionLibraryEntryCache: nextCache,
      extensionLastMetaBadgeLabel: metaBadgeFromAnalysis(analysis),
    });
  }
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

/** Açık app sekmesindeki content script ile oturum senkronu (SW’den cookie gitmeyebilir). */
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
): Promise<{
  ok: true;
  data: LearnerAnalysisJson;
  fromCache?: boolean;
} | null> {
  const tabs = await chrome.tabs.query({ url: tabUrlPatterns(origin) });
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    try {
      const r = (await chrome.tabs.sendMessage(tab.id, {
        type: "TRANSLATE_FETCH",
        text: trimmed,
        refresh: refresh === true,
      })) as
        | {
            ok?: boolean;
            status?: number;
            json?: {
              ok?: boolean;
              data?: LearnerAnalysisJson;
              fromCache?: boolean;
              error?: string;
            };
          }
        | undefined;
      if (!r?.ok || r.json === undefined) continue;
      if (r.status === 401) {
        await chrome.storage.local.set({
          extensionAuthenticated: false,
          translateUi: { status: "logged_out" },
        });
        return null;
      }
      const j = r.json;
      if (j.ok && j.data) {
        return {
          ok: true,
          data: j.data,
          fromCache: j.fromCache === true,
        };
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function runTranslate(
  text: string,
  context: { tabId?: number; windowId: number },
  opts?: { refresh?: boolean },
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  // Önce paneli aç: SW içinde chip’ten gelen mesajda, await’ten önce jest kaybolabiliyor.
  console.info("[translate-ext][bg] runTranslate: open side panel first", {
    tabId: context.tabId,
    windowId: context.windowId,
    textPreview: trimmed.slice(0, 80),
  });
  try {
    if (typeof context.tabId === "number") {
      await chrome.sidePanel.open({ tabId: context.tabId });
      console.info("[translate-ext][bg] sidePanel.open ok (tabId)", context.tabId);
    } else {
      await chrome.sidePanel.open({ windowId: context.windowId });
      console.info("[translate-ext][bg] sidePanel.open ok (windowId)", context.windowId);
    }
  } catch (e) {
    console.warn("[translate-ext][bg] sidePanel.open primary failed, fallback windowId", e);
    try {
      await chrome.sidePanel.open({ windowId: context.windowId });
      console.info("[translate-ext][bg] sidePanel.open ok (fallback windowId)", context.windowId);
    } catch (fallbackErr) {
      console.error("[translate-ext][bg] sidePanel.open failed completely", e, fallbackErr);
    }
  }

  const loadingState: TranslateUiState = {
    status: "loading",
    sourceText: trimmed,
  };
  const prevSnap = await chrome.storage.local.get("translateUi");
  const prevUi = prevSnap.translateUi as TranslateUiState | undefined;
  const badgeFromPrev =
    prevUi?.status === "done"
      ? metaBadgeFromAnalysis(prevUi.result)
      : undefined;
  await chrome.storage.local.set({
    translateUi: loadingState,
    extensionPanelSurface: "translate",
    ...(badgeFromPrev
      ? { extensionLastMetaBadgeLabel: badgeFromPrev }
      : {}),
  });
  console.info("[translate-ext][bg] translateUi set to loading");

  // Auth sync runs after the panel is already open and showing a spinner.
  await syncSettingsFromServer();

  const { extensionAuthenticated } = await chrome.storage.local.get(
    "extensionAuthenticated",
  );
  if (extensionAuthenticated !== true) {
    await chrome.storage.local.set({ translateUi: { status: "logged_out" } });
    return;
  }

  const origin = await getApiOrigin();
  const url = `${origin}/api/translate`;

  try {
    const res = await fetchExt(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: trimmed,
        refresh: opts?.refresh === true,
      }),
    });

    if (res.status === 401) {
      const via = await translateViaContentTab(origin, trimmed, opts?.refresh);
      if (via) {
        const done: TranslateUiState = {
          status: "done",
          result: via.data,
          fromCache: via.fromCache,
        };
        await chrome.storage.local.set({
          translateUi: done,
          extensionLastMetaBadgeLabel: metaBadgeFromAnalysis(via.data),
        });
        void fetchLibraryRecent();
        return;
      }
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
      });
      return;
    }

    const data = (await res.json()) as {
      ok?: boolean;
      data?: LearnerAnalysisJson;
      fromCache?: boolean;
      error?: string;
    };

    if (data.ok && data.data) {
      const done: TranslateUiState = {
        status: "done",
        result: data.data,
        fromCache: data.fromCache === true,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromAnalysis(data.data),
      });
      void fetchLibraryRecent();
    } else {
      const err: TranslateUiState = {
        status: "error",
        message: data.error ?? "Could not load analysis.",
      };
      await chrome.storage.local.set({ translateUi: err });
    }
  } catch {
    const via = await translateViaContentTab(origin, trimmed, opts?.refresh);
    if (via) {
      const done: TranslateUiState = {
        status: "done",
        result: via.data,
        fromCache: via.fromCache,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromAnalysis(via.data),
      });
      void fetchLibraryRecent();
      return;
    }
    const err: TranslateUiState = {
      status: "error",
      message:
        "Could not reach the server. Is Next.js running (npm run dev) and is the API URL correct?",
    };
    await chrome.storage.local.set({ translateUi: err });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "FETCH_LIBRARY_RECENT") {
    void fetchLibraryRecent().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === "FETCH_LIBRARY_ENTRY" && typeof message.id === "string") {
    void fetchLibraryEntryById(message.id).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === "TRANSLATE" && typeof message.text === "string") {
    void (async () => {
      const tabId = sender.tab?.id;
      let windowId = sender.tab?.windowId;
      console.info("[translate-ext][bg] onMessage TRANSLATE", {
        tabId,
        windowId,
        senderUrl: sender.tab?.url?.slice(0, 120),
      });
      if (windowId === undefined) {
        const w = await chrome.windows.getCurrent();
        windowId = w.id;
        console.info("[translate-ext][bg] windowId from getCurrent", windowId);
      }
      if (windowId === undefined) {
        console.error("[translate-ext][bg] no windowId, abort");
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
        },
      );
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "REQUEST_AUTH_REFRESH") {
    void syncSettingsFromServer().then(() => sendResponse({ ok: true }));
    return true;
  }
  return undefined;
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "translate-selection") return;
  void (async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id || tab.windowId === undefined) return;

    chrome.tabs.sendMessage(
      tab.id,
      { type: "REQUEST_SELECTION" },
      (resp: { text?: string | null } | undefined) => {
        if (chrome.runtime.lastError) return;
        const text = resp?.text;
        if (text && tab.windowId !== undefined) {
          void runTranslate(text, {
            tabId: tab.id,
            windowId: tab.windowId,
          });
        }
      },
    );
  })();
});

export {};
