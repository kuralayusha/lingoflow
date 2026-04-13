const DEFAULT_API_ORIGIN = "http://localhost:3000";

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
      void chrome.storage.local.set({ apiOrigin: DEFAULT_API_ORIGIN });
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
  return DEFAULT_API_ORIGIN;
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
  const origin = await getApiOrigin();
  let data: SettingsGetResponse | null = null;
  try {
    const res = await fetchExt(`${origin}/api/settings`);
    data = (await res.json()) as SettingsGetResponse;
  } catch {
    data = null;
  }

  if (data?.ok) {
    await applySettingsPatch(data);
    if (data.authenticated === true) return;
  }

  await syncAuthViaContentTab(origin);
}

async function translateViaContentTab(
  origin: string,
  trimmed: string,
  refresh?: boolean,
): Promise<{ ok: true; data: LearnerAnalysisJson; fromCache?: boolean } | null> {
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
  windowId: number,
  opts?: { refresh?: boolean },
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  await syncSettingsFromServer();

  const { extensionAuthenticated } = await chrome.storage.local.get(
    "extensionAuthenticated",
  );
  if (extensionAuthenticated !== true) {
    try {
      await chrome.sidePanel.open({ windowId });
    } catch (e) {
      console.error("[translate-ext] sidePanel.open", e);
    }
    await chrome.storage.local.set({ translateUi: { status: "logged_out" } });
    return;
  }

  const loadingState: TranslateUiState = {
    status: "loading",
    sourceText: trimmed,
  };
  await chrome.storage.local.set({ translateUi: loadingState });

  try {
    await chrome.sidePanel.open({ windowId });
  } catch (e) {
    console.error("[translate-ext] sidePanel.open", e);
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
        await chrome.storage.local.set({ translateUi: done });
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
      await chrome.storage.local.set({ translateUi: done });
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
      await chrome.storage.local.set({ translateUi: done });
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
  if (message?.type === "TRANSLATE" && typeof message.text === "string") {
    void (async () => {
      let windowId = sender.tab?.windowId;
      if (windowId === undefined) {
        const w = await chrome.windows.getCurrent();
        windowId = w.id;
      }
      if (windowId === undefined) {
        sendResponse({ ok: false });
        return;
      }
      await runTranslate(message.text, windowId, {
        refresh: message.refresh === true,
      });
      sendResponse({ ok: true });
    })();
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
          void runTranslate(text, tab.windowId);
        }
      },
    );
  })();
});

export {};
