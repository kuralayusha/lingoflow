import { DEFAULT_APP_ORIGIN } from "./config";
import { lf, lfPreview } from "./ext-logger";
import {
  isLearnerAnalysisJson,
  isTranslateSuccessEnvelope,
  metaBadgeFromDoneUi,
  metaBadgeFromEnvelope,
  metaBadgeFromLearner,
  type LearnerAnalysisJson,
  type TranslateSuccessEnvelope,
  type TranslateUiState,
} from "./translate-envelope";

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
  const patch: Record<string, unknown> = {};
  /** SW → localhost isteğinde çerez sıklıkla gitmez; false ile oturumu silmeyelim (içerik sekmesi sonra doğrular). */
  if (authenticated) {
    patch.extensionAuthenticated = true;
  }
  if (data.extensionUi && typeof data.extensionUi === "object") {
    patch.extensionUi = data.extensionUi;
    patch.extensionUiLang = data.targetLanguage ?? "en";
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
      source: "library",
      result: fast,
      fromCache: true,
    };
    await chrome.storage.local.set({
      translateUi: done,
      extensionLastMetaBadgeLabel: metaBadgeFromLearner(fast),
      extensionTranslateNavStack: [],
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
      source: "library",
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
      extensionLastMetaBadgeLabel: metaBadgeFromLearner(analysis),
      extensionTranslateNavStack: [],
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
  parentSentence?: string,
): Promise<{
  ok: true;
  envelope: TranslateSuccessEnvelope;
  selectionText: string;
  parentSentence?: string;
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
        parentSentence:
          typeof parentSentence === "string" && parentSentence.trim().length > 0
            ? parentSentence
            : undefined,
      })) as
        | {
            ok?: boolean;
            status?: number;
            json?: unknown;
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

/** Panel açılışı jest / Chrome sürümüne göre takılabiliyor; translate akışını bloklamasın. */
async function openSidePanelBestEffort(context: {
  tabId?: number;
  windowId: number;
}): Promise<void> {
  const attempt = async (): Promise<void> => {
    try {
      if (typeof context.tabId === "number") {
        await chrome.sidePanel.open({ tabId: context.tabId });
        lf.info("bg", "Yan panel açıldı (sekme)", { tabId: context.tabId });
        return;
      }
      await chrome.sidePanel.open({ windowId: context.windowId });
      lf.info("bg", "Yan panel açıldı (pencere)", { windowId: context.windowId });
    } catch (e) {
      lf.warn("bg", "Yan panel birincil açılış başarısız, pencere ile deneniyor", {
        hata: String(e),
        windowId: context.windowId,
      });
      try {
        await chrome.sidePanel.open({ windowId: context.windowId });
        lf.info("bg", "Yan panel yedek açılışla açıldı", { windowId: context.windowId });
      } catch (fallbackErr) {
        lf.error("bg", "Yan panel açılamadı (çeviri yine de sürüyor)", {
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
        lf.warn("bg", "Yan panel açılışı zaman aşımı — çeviri akışı devam ediyor", {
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

  lf.info("bg", "Çeviri başlatıldı", {
    tabId: context.tabId ?? null,
    windowId: context.windowId,
    seçimUzunluk: trimmed.length,
    seçimÖnizleme: lfPreview(trimmed, 120),
    yenile: opts?.refresh === true,
    üstCümle: opts?.parentSentence ? lfPreview(opts.parentSentence, 80) : null,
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
  ]);
  const prevUi = prevSnap.translateUi as TranslateUiState | undefined;
  const badgeFromPrev =
    prevUi?.status === "done" ? metaBadgeFromDoneUi(prevUi) : undefined;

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
    extensionPanelSurface: "translate",
    ...(badgeFromPrev
      ? { extensionLastMetaBadgeLabel: badgeFromPrev }
      : {}),
  };
  if (nextStack !== undefined) {
    patch.extensionTranslateNavStack = nextStack;
  }
  await chrome.storage.local.set(patch);
  lf.info("bg", "Arayüz: yükleme durumu kaydedildi", {
    panelYüzeyi: "translate",
  });

  void openSidePanelBestEffort(context);

  // Auth + UI dizesi; SW çerezsiz false dönebilir — çeviri isteğini yine de dene (401 → content tab köprüsü).
  await syncSettingsFromServer();

  const origin = await getApiOrigin();
  const url = `${origin}/api/translate`;

  lf.info("bg", "Ayarlar senkronu bitti — çeviri POST isteği", {
    apiOrigin: origin,
    uçNokta: "/api/translate",
  });

  try {
    const res = await fetchExt(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: trimmed,
        refresh: opts?.refresh === true,
        ...(opts?.parentSentence?.trim()
          ? { parentSentence: opts.parentSentence.trim() }
          : {}),
      }),
    });

    lf.info("bg", "Çeviri HTTP yanıtı", {
      durum: res.status,
      durumMetni: res.statusText,
    });

    if (res.status === 401) {
      lf.warn("bg", "401 Yetkisiz — açık uygulama sekmesi üzerinden köprü deneniyor", {
        origin,
      });
      const via = await translateViaContentTab(
        origin,
        trimmed,
        opts?.refresh,
        opts?.parentSentence,
      );
      if (via) {
        const done: TranslateUiState = {
          status: "done",
          source: "translate",
          envelope: via.envelope,
          selectionText: via.selectionText,
          parentSentence: via.parentSentence,
          fromCache: via.fromCache,
        };
        await chrome.storage.local.set({
          translateUi: done,
          extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(via.envelope),
          extensionAuthenticated: true,
        });
        void fetchLibraryRecent();
        lf.info("bg", "Çeviri bitti (köprü, oturum sekmesiyle)", {
          tür: via.envelope.kind,
          önbellek: via.fromCache === true,
          kaynakDil: via.envelope.sourceLang,
          hedefDil: via.envelope.targetLang,
        });
        return;
      }
      await chrome.storage.local.set({
        extensionAuthenticated: false,
        translateUi: { status: "logged_out" },
      });
      lf.warn("bg", "Çeviri iptal: oturum yok ve köprü başarısız", { origin });
      return;
    }

    const data = (await res.json()) as Record<string, unknown>;

    if (res.status === 422) {
      const msg =
        typeof data.error === "string"
          ? data.error
          : "Seçim geçerli bir ifade olarak işlenemedi.";
      const err: TranslateUiState = {
        status: "error",
        message: msg,
      };
      await chrome.storage.local.set({ translateUi: err });
      lf.warn("bg", "422 Doğrulama — seçim reddedildi", { mesaj: lfPreview(msg, 200) });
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
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(data),
        extensionAuthenticated: true,
      });
      void fetchLibraryRecent();
      lf.info("bg", "Çeviri bitti (çok adımlı yanıt)", {
        tür: data.kind,
        önbellek: data.fromCache === true,
        kaynakDil: data.sourceLang,
        hedefDil: data.targetLang,
        kayıtId: data.recordId ?? null,
      });
    } else if (data.ok === true && isLearnerAnalysisJson(data.data)) {
      const done: TranslateUiState = {
        status: "done",
        source: "library",
        result: data.data,
        fromCache: data.fromCache === true,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromLearner(data.data),
        extensionAuthenticated: true,
      });
      void fetchLibraryRecent();
      lf.info("bg", "Çeviri bitti (klasik kelime analizi)", {
        önbellek: data.fromCache === true,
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
      await chrome.storage.local.set({ translateUi: err });
      lf.warn("bg", "API gövdesi tanınmadı — hata durumu yazıldı", {
        httpDurum: res.status,
        okAlan: data.ok,
        hata:
          typeof data.error === "string" ? lfPreview(data.error, 160) : undefined,
      });
    }
  } catch (ilk) {
    lf.warn("bg", "Ağ / ayrıştırma hatası — köprü deneniyor", {
      hata: String(ilk),
      origin,
    });
    const via = await translateViaContentTab(
      origin,
      trimmed,
      opts?.refresh,
      opts?.parentSentence,
    );
    if (via) {
      const done: TranslateUiState = {
        status: "done",
        source: "translate",
        envelope: via.envelope,
        selectionText: via.selectionText,
        parentSentence: via.parentSentence,
        fromCache: via.fromCache,
      };
      await chrome.storage.local.set({
        translateUi: done,
        extensionLastMetaBadgeLabel: metaBadgeFromEnvelope(via.envelope),
        extensionAuthenticated: true,
      });
      void fetchLibraryRecent();
      lf.info("bg", "Çeviri bitti (köprü, ağ hatası sonrası)", {
        tür: via.envelope.kind,
        önbellek: via.fromCache === true,
      });
      return;
    }
    const err: TranslateUiState = {
      status: "error",
      message:
        "Could not reach the server. Is Next.js running (npm run dev) and is the API URL correct?",
    };
    await chrome.storage.local.set({ translateUi: err });
    lf.error("bg", "Çeviri başarısız: sunucuya ulaşılamadı", {
      hata: String(ilk),
      origin,
    });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "TRANSLATE_NAV_BACK") {
    void (async () => {
      const snap = await chrome.storage.local.get("extensionTranslateNavStack");
      const stack =
        (snap.extensionTranslateNavStack as TranslateUiState[] | undefined) ?? [];
      if (stack.length === 0) {
        sendResponse({ ok: false });
        return;
      }
      const restored = stack[stack.length - 1]!;
      const nextStack = stack.slice(0, -1);
      const badge = metaBadgeFromDoneUi(restored);
      await chrome.storage.local.set({
        translateUi: restored,
        extensionTranslateNavStack: nextStack,
        ...(badge ? { extensionLastMetaBadgeLabel: badge } : {}),
        extensionPanelSurface: "translate",
      });
      sendResponse({ ok: true });
    })();
    return true;
  }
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
      lf.info("bg", "Mesaj alındı: TRANSLATE", {
        tabId: tabId ?? null,
        windowId: windowId ?? null,
        gönderen: sender.tab?.url ? lfPreview(sender.tab.url, 100) : null,
      });
      if (windowId === undefined) {
        const w = await chrome.windows.getCurrent();
        windowId = w.id;
        lf.info("bg", "windowId yoktu — getCurrent ile alındı", {
          windowId: windowId ?? null,
        });
      }
      if (windowId === undefined) {
        lf.error("bg", "TRANSLATE iptal: pencere kimliği yok", {});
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
      lf.info("bg", "TRANSLATE mesajı işlendi (runTranslate tamamlandı)", {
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
  return undefined;
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "translate-selection") return;
  void (async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id || tab.windowId === undefined) {
      lf.warn("bg", "Kısayol: aktif sekme veya pencere yok", { komut: command });
      return;
    }

    lf.info("bg", "Kısayol: seçim isteniyor (translate-selection)", {
      tabId: tab.id,
    });

    chrome.tabs.sendMessage(
      tab.id,
      { type: "REQUEST_SELECTION" },
      (resp: { text?: string | null } | undefined) => {
        if (chrome.runtime.lastError) {
          lf.warn("bg", "Kısayol: içerik betiğine ulaşılamadı", {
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
          lf.info("bg", "Kısayol: boş seçim — çeviri başlatılmadı", {
            tabId: tab.id,
          });
        }
      },
    );
  })();
});

export {};
