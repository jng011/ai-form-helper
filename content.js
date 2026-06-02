(() => {
  if (window.__aiFormHelperLoaded) return;
  window.__aiFormHelperLoaded = true;

  let tooltip = null;
  let dismissTimer = null;
  let dot = null;
  let listening = false; // are we in "highlight mode"
  let listeningWithContext = false;
  let lastToggleAt = 0;

  window._aiLastX = window.innerWidth / 2;
  window._aiLastY = window.innerHeight / 2;

  document.addEventListener("mousemove", (e) => {
    window._aiLastX = e.clientX;
    window._aiLastY = e.clientY;
  });

  // ── Red dot ──────────────────────────────────────────────
  function showDot(useContext = false) {
    if (dot) return;
    dot = document.createElement("div");
    Object.assign(dot.style, {
      position: "fixed",
      zIndex: "2147483647",
      bottom: "18px",
      right: "18px",
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: useContext ? "rgba(120, 95, 255, 0.9)" : "rgba(220, 50, 50, 0.85)",
      boxShadow: useContext ? "0 0 6px rgba(120,95,255,0.7)" : "0 0 5px rgba(220,50,50,0.6)",
      pointerEvents: "none",
      transition: "opacity 0.15s ease"
    });
    document.body.appendChild(dot);
  }

  function removeDot() {
    if (dot) { dot.remove(); dot = null; }
  }

  // ── Tooltip helpers ───────────────────────────────────────
  function removeTooltip() {
    if (dismissTimer) { clearTimeout(dismissTimer); dismissTimer = null; }
    if (tooltip) { tooltip.remove(); tooltip = null; }
  }

  function getBgColorUnderPoint(x, y) {
    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      if (el === tooltip || el === dot) continue;
      const bg = window.getComputedStyle(el).backgroundColor;
      if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") continue;
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (m) return { r: +m[1], g: +m[2], b: +m[3] };
    }
    return { r: 255, g: 255, b: 255 };
  }

  function luminance({ r, g, b }) {
    return [r, g, b].reduce((sum, v, i) => {
      v /= 255;
      v = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      return sum + v * [0.2126, 0.7152, 0.0722][i];
    }, 0);
  }

  function getSubtleColor(bg, isError) {
    if (isError) return "rgba(210, 70, 70, 0.8)";
    const isDark = luminance(bg) < 0.4;
    if (isDark) {
      return `rgba(${Math.min(255,bg.r+55)}, ${Math.min(255,bg.g+55)}, ${Math.min(255,bg.b+55)}, 0.75)`;
    } else {
      return `rgba(${Math.max(0,bg.r-70)}, ${Math.max(0,bg.g-70)}, ${Math.max(0,bg.b-70)}, 0.72)`;
    }
  }

  function getSubtleBg(bg, isError) {
    if (isError) return "rgba(40,10,10,0.55)";
    return `rgba(${bg.r}, ${bg.g}, ${bg.b}, 0.5)`;
  }

  function placeTooltip(x, y) {
    const OFFSET = 12;
    let left = x + OFFSET;
    let top = y + OFFSET;
    document.body.appendChild(tooltip);
    const rect = tooltip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (left + rect.width > vw - 8) left = x - rect.width - OFFSET;
    if (top + rect.height > vh - 8) top = y - rect.height - OFFSET;
    if (left < 8) left = 8;
    if (top < 8) top = 8;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function makeBase() {
    removeTooltip();
    tooltip = document.createElement("div");
    Object.assign(tooltip.style, {
      position: "fixed",
      zIndex: "2147483647",
      borderRadius: "4px",
      padding: "4px 9px",
      fontFamily: "monospace",
      fontSize: "13px",
      fontWeight: "600",
      opacity: "0",
      transition: "opacity 0.12s ease",
      pointerEvents: "none",
      whiteSpace: "pre-wrap",
      wordBreak: "break-word",
      maxWidth: "320px",
      lineHeight: "1.4",
      border: "none",
      outline: "none",
      boxShadow: "none"
    });
  }

  function showLoading(x, y) {
    makeBase();
    const bg = getBgColorUnderPoint(x, y);
    tooltip.style.background = getSubtleBg(bg, false);
    tooltip.style.color = getSubtleColor(bg, false);
    tooltip.textContent = "…";
    placeTooltip(x, y);
    requestAnimationFrame(() => { if (tooltip) tooltip.style.opacity = "1"; });
  }

  function showAnswer(answer, isError, x, y) {
    const alreadyPlaced = tooltip && tooltip.parentNode;
    if (!tooltip) makeBase();
    const bg = getBgColorUnderPoint(x, y);
    tooltip.style.background = getSubtleBg(bg, isError);
    tooltip.style.color = getSubtleColor(bg, isError);
    tooltip.style.pointerEvents = "auto";
    tooltip.textContent = answer;
    if (!alreadyPlaced) placeTooltip(x, y);
    requestAnimationFrame(() => { if (tooltip) tooltip.style.opacity = "1"; });
    const delay = isError ? 5000 : 10000;
    dismissTimer = setTimeout(() => {
      if (tooltip) {
        tooltip.style.opacity = "0";
        setTimeout(removeTooltip, 150);
      }
    }, delay);
  }

  // ── Ask AI with selected text ─────────────────────────────
  function askWithSelection(x, y, useContext) {
    const text = window.getSelection()?.toString()?.trim();
    if (!text) {
      removeDot();
      listening = false;
      listeningWithContext = false;
      return;
    }

    showLoading(x, y);

    chrome.runtime.sendMessage({ type: "ASK", text, useContext }, (res) => {
      if (chrome.runtime.lastError) {
        showAnswer("Error", true, x, y);
        return;
      }
      showAnswer(res.answer, res.isError, x, y);
    });
  }

  function toggleListening(useContext = false) {
    const now = Date.now();
    if (now - lastToggleAt < 150) return;
    lastToggleAt = now;

    if (listening) {
      removeDot();
      listening = false;
      listeningWithContext = false;
      removeTooltip();
      return;
    }

    listening = true;
    listeningWithContext = useContext;
    showDot(useContext);
  }

  // ── Option+Z keydown — enter listening mode ───────────────
  document.addEventListener("keydown", (e) => {
    // Alt key = Option on Mac. Key 'z' or 'Z' or 'Ω'
    if (e.altKey && (e.key === "z" || e.key === "Z" || e.key === "Ω" || e.code === "KeyZ")) {
      e.preventDefault(); // prevent Ω from being typed
      e.stopPropagation();
      toggleListening(e.shiftKey);
    }
  }, true); // capture phase so we beat the page

  // ── Mouseup — if listening and there's a selection, fire ──
  document.addEventListener("mouseup", (e) => {
    if (!listening) return;
    const x = e.clientX;
    const y = e.clientY;
    const useContext = listeningWithContext;
    // Small delay so selection is finalized
    setTimeout(() => {
      removeDot();
      listening = false;
      listeningWithContext = false;
      askWithSelection(x, y, useContext);
    }, 80);
  });

  // Escape to cancel
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      removeDot();
      listening = false;
      listeningWithContext = false;
      removeTooltip();
    }
  });

  document.addEventListener("click", (e) => {
    if (tooltip && !tooltip.contains(e.target)) removeTooltip();
  });

  // ── Messages from background (context menu fallback) ──────
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "TOGGLE_LISTENING") toggleListening(Boolean(msg.useContext));
    else if (msg.type === "SHOW_LOADING") showLoading(msg.cursorPos?.x ?? window._aiLastX, msg.cursorPos?.y ?? window._aiLastY);
    else if (msg.type === "SHOW_ANSWER") showAnswer(msg.answer, msg.isError, msg.cursorPos?.x ?? window._aiLastX, msg.cursorPos?.y ?? window._aiLastY);
    else if (msg.type === "CLEAR_UI") {
      removeDot();
      removeTooltip();
      listening = false;
      listeningWithContext = false;
    }
  });
})();
