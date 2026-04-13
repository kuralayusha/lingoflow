const CHIP_ID = "translate-ext-chip";

function removeChip(): void {
  const el = document.getElementById(CHIP_ID);
  if (el) el.remove();
}

function showChip(rect: DOMRect, text: string): void {
  removeChip();

  const wrap = document.createElement("div");
  wrap.id = CHIP_ID;
  wrap.setAttribute("role", "presentation");
  wrap.style.cssText = [
    "position:fixed",
    "z-index:2147483647",
    "left:0",
    "top:0",
    "transform:translate(-50%,0)",
    "pointer-events:auto",
    "animation:translateExtChipIn 0.18s ease-out",
  ].join(";");

  const left = rect.left + rect.width / 2;
  const top = rect.bottom + 8;
  wrap.style.left = `${left}px`;
  wrap.style.top = `${top}px`;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Analyze";
  btn.style.cssText = [
    "appearance:none",
    "border:1px solid #e4e4e7",
    "border-radius:9999px",
    "padding:10px 18px",
    "font:600 13px/1.2 system-ui,-apple-system,sans-serif",
    "color:#fff",
    "background:#059669",
    "box-shadow:0 1px 2px rgba(0,0,0,.08)",
    "cursor:pointer",
    "min-height:44px",
  ].join(";");

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeChip();
    void chrome.runtime.sendMessage({ type: "TRANSLATE", text });
  });

  wrap.appendChild(btn);
  document.documentElement.appendChild(wrap);

  if (!document.getElementById("translate-ext-chip-style")) {
    const st = document.createElement("style");
    st.id = "translate-ext-chip-style";
    st.textContent = `@keyframes translateExtChipIn{from{opacity:0;transform:translate(-50%,4px)}to{opacity:1;transform:translate(-50%,0)}}`;
    document.documentElement.appendChild(st);
  }
}

document.addEventListener(
  "mouseup",
  () => {
    window.setTimeout(() => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (!text || !sel || sel.rangeCount === 0) {
        removeChip();
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width < 1 && rect.height < 1) {
        removeChip();
        return;
      }
      showChip(rect, text);
    }, 0);
  },
  true,
);

document.addEventListener("scroll", removeChip, true);

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg?.type === "REQUEST_SELECTION") {
    const text = window.getSelection()?.toString().trim() ?? "";
    sendResponse({ text: text || null });
  }
  return true;
});

export {};
