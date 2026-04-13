const DEFAULT_API_ORIGIN = "http://localhost:3000";

/** API `data` ile uyumlu (src/lib/learner-analysis.ts) */
type LearnerAnalysisJson = {
  inputType: "word" | "sentence" | "multiple";
  original: string;
  targetLanguage: string;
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
  examples: { source: string; target: string }[];
};

type TranslateUiState =
  | { status: "idle" }
  | { status: "loading"; sourceText: string }
  | { status: "done"; result: LearnerAnalysisJson }
  | { status: "error"; message: string };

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

/** Cache extension UI strings + locale for the side panel (GET /api/settings). */
async function syncSettingsFromServer(): Promise<void> {
  const origin = await getApiOrigin();
  try {
    const res = await fetch(`${origin}/api/settings`);
    const data = (await res.json()) as {
      ok?: boolean;
      targetLanguage?: string;
      extensionUi?: Record<string, string>;
    };
    if (data.ok && data.extensionUi && typeof data.extensionUi === "object") {
      await chrome.storage.local.set({
        extensionUi: data.extensionUi,
        extensionUiLang: data.targetLanguage ?? "en",
      });
    }
  } catch {
    /* offline / CORS — panel falls back to English */
  }
}

async function runTranslate(text: string, windowId: number): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  await syncSettingsFromServer();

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
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: trimmed }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      data?: LearnerAnalysisJson;
      error?: string;
    };

    if (data.ok && data.data) {
      const done: TranslateUiState = { status: "done", result: data.data };
      await chrome.storage.local.set({ translateUi: done });
    } else {
      const err: TranslateUiState = {
        status: "error",
        message: data.error ?? "Could not load analysis.",
      };
      await chrome.storage.local.set({ translateUi: err });
    }
  } catch {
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
    const windowId = sender.tab?.windowId;
    if (windowId === undefined) {
      sendResponse({ ok: false });
      return;
    }
    void runTranslate(message.text, windowId).then(() => {
      sendResponse({ ok: true });
    });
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
