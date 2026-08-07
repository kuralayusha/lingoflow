/**
 * Side panel TTS: Gemini via POST /api/tts, Web Speech fallback on failure.
 * Single global playback; toggle play/stop on the active button.
 */

const MAX_TTS_CHARS = 2000;

type TtsBtnState = "idle" | "loading" | "playing";

let activeBtn: HTMLButtonElement | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeFetchAbort: AbortController | null = null;
let webSpeechUtterance: SpeechSynthesisUtterance | null = null;

function setBtnState(btn: HTMLButtonElement, state: TtsBtnState): void {
  btn.dataset.ttsState = state;
  btn.setAttribute("aria-busy", state === "loading" ? "true" : "false");
  const play = btn.dataset.ttsPlayLabel ?? "Play";
  const stop = btn.dataset.ttsStopLabel ?? "Stop";
  btn.setAttribute(
    "aria-label",
    state === "playing" || state === "loading" ? stop : play,
  );
  btn.classList.toggle("tts-btn--loading", state === "loading");
  btn.classList.toggle("tts-btn--playing", state === "playing");
}

function stopAllPlayback(): void {
  activeFetchAbort?.abort();
  activeFetchAbort = null;

  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.removeAttribute("src");
      activeAudio.load();
    } catch {
      /* ignore */
    }
    activeAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }

  if (typeof speechSynthesis !== "undefined") {
    speechSynthesis.cancel();
  }
  webSpeechUtterance = null;

  if (activeBtn) {
    setBtnState(activeBtn, "idle");
    activeBtn = null;
  }
}

function flashError(btn: HTMLButtonElement): void {
  btn.classList.add("tts-btn--error");
  window.setTimeout(() => btn.classList.remove("tts-btn--error"), 900);
}

function playWithWebSpeech(
  btn: HTMLButtonElement,
  text: string,
  lang: string,
): void {
  if (typeof speechSynthesis === "undefined") {
    flashError(btn);
    setBtnState(btn, "idle");
    activeBtn = null;
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  if (lang) u.lang = lang;
  webSpeechUtterance = u;
  u.onend = () => {
    if (activeBtn === btn) {
      setBtnState(btn, "idle");
      activeBtn = null;
    }
    webSpeechUtterance = null;
  };
  u.onerror = () => {
    flashError(btn);
    if (activeBtn === btn) {
      setBtnState(btn, "idle");
      activeBtn = null;
    }
    webSpeechUtterance = null;
  };
  setBtnState(btn, "playing");
  speechSynthesis.speak(u);
}

async function resolveApiOrigin(): Promise<string> {
  const stored = await chrome.storage.local.get("apiOrigin");
  const origin =
    typeof stored.apiOrigin === "string" && stored.apiOrigin.length > 0
      ? stored.apiOrigin.replace(/\/$/, "")
      : "";
  return origin;
}

async function startPlayback(btn: HTMLButtonElement): Promise<void> {
  const rawText = (btn.dataset.ttsText ?? "").trim();
  const lang = (btn.dataset.ttsLang ?? "").trim().toLowerCase().slice(0, 8);
  if (!rawText) return;

  const text =
    rawText.length > MAX_TTS_CHARS ? rawText.slice(0, MAX_TTS_CHARS) : rawText;

  stopAllPlayback();
  activeBtn = btn;
  setBtnState(btn, "loading");

  const origin = await resolveApiOrigin();
  if (!origin) {
    playWithWebSpeech(btn, text, lang);
    return;
  }

  const ac = new AbortController();
  activeFetchAbort = ac;

  try {
    const res = await fetch(`${origin}/api/tts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        ...(lang.length >= 2 ? { lang } : {}),
      }),
      signal: ac.signal,
    });

    if (ac.signal.aborted || activeBtn !== btn) return;

    if (!res.ok) {
      playWithWebSpeech(btn, text, lang);
      return;
    }

    const blob = await res.blob();
    if (ac.signal.aborted || activeBtn !== btn) return;

    const url = URL.createObjectURL(blob);
    activeObjectUrl = url;
    const audio = new Audio(url);
    activeAudio = audio;
    audio.onended = () => {
      if (activeBtn === btn) {
        setBtnState(btn, "idle");
        activeBtn = null;
      }
      if (activeObjectUrl === url) {
        URL.revokeObjectURL(url);
        activeObjectUrl = null;
      }
      activeAudio = null;
    };
    audio.onerror = () => {
      flashError(btn);
      stopAllPlayback();
      playWithWebSpeech(btn, text, lang);
    };
    setBtnState(btn, "playing");
    await audio.play();
  } catch (err) {
    if (ac.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      return;
    }
    if (activeBtn !== btn) return;
    playWithWebSpeech(btn, text, lang);
  } finally {
    if (activeFetchAbort === ac) activeFetchAbort = null;
  }
}

function onTtsClick(btn: HTMLButtonElement): void {
  const state = btn.dataset.ttsState ?? "idle";
  if (state === "playing" || state === "loading") {
    if (activeBtn === btn) {
      stopAllPlayback();
      return;
    }
    stopAllPlayback();
  }
  void startPlayback(btn);
}

export function wireTtsButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>("button.tts-btn").forEach((btn) => {
    if (btn.dataset.ttsWired === "1") return;
    btn.dataset.ttsWired = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onTtsClick(btn);
    });
  });
}

/** Call when panel is re-painted so audio does not keep playing against a detached button. */
export function resetTtsPlayback(): void {
  stopAllPlayback();
}
