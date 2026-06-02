let isProcessing = false;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "askAI",
    title: "Generate Transcript",
    contexts: ["selection"]
  });
});

async function safeSend(tabId, msg) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  } catch (_) {}
  try {
    await chrome.tabs.sendMessage(tabId, msg);
  } catch (err) {
    console.warn("Message send failed:", err.message);
  }
}

const MAX_CONTEXT_CHARS = 60000;

function classifyApiError(status, errorMsg) {
  if (status === 401) return "Invalid API key";
  if (status === 403) return "Key has no access";
  if (status === 402) return "Out of credits";
  if (status === 429) return "Rate limited";
  if (status === 400 && errorMsg?.includes("model")) return "Bad model name";
  if (status >= 500) return "Provider error";
  if (errorMsg?.toLowerCase().includes("invalid api key")) return "Invalid API key";
  if (errorMsg?.toLowerCase().includes("auth")) return "Auth failed";
  return `Error ${status}`;
}

async function askAI(text, useContext = false) {
  const settings = await chrome.storage.local.get(["apiKey", "apiUrl", "model", "contextName", "contextText"]);
  const apiKey = settings.apiKey || "";
  const apiUrl = settings.apiUrl || "https://openrouter.ai/api/v1/chat/completions";
  const model = settings.model || "openai/gpt-4o-mini";
  const contextText = settings.contextText || "";
  const contextName = settings.contextName || "reference document";

  if (!apiKey) return { answer: "No key set", isError: true };
  if (useContext && !contextText) return { answer: "No doc set", isError: true };

  const looksValid = apiKey.length > 10 && /^[a-zA-Z0-9\-_.]+$/.test(apiKey);
  if (!looksValid) return { answer: "Malformed key", isError: true };

  const systemPrompt = useContext
    ? `Answer using the reference document when it helps.
- Prefer the reference document over general knowledge.
- Multiple choice: reply with ONLY the letter unless context requires a short answer
- True/False: reply with ONLY "True" or "False"
- Short answer: reply with ONLY the answer, 1-8 words max
- Never explain unless the selected text explicitly asks for an explanation.`
    : `Answer questions in the most minimal way possible.
- Multiple choice: reply with ONLY the letter (e.g. "B")
- True/False: reply with ONLY "True" or "False"
- Short answer: reply with ONLY the answer, 1-5 words max
- Never explain. Never use punctuation unless needed. Never say anything except the answer itself.`;

  const userContent = useContext
    ? `Reference document (${contextName}):
${contextText.slice(0, MAX_CONTEXT_CHARS)}

Selected text:
${text}`
    : text;

  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": "chrome-extension://transcript-generator",
        "X-Title": "Transcript Generator"
      },
      body: JSON.stringify({
        model,
        max_tokens: useContext ? 60 : 20,
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          { role: "user", content: userContent }
        ]
      })
    });

    if (!response.ok) {
      let errorMsg = "";
      try { const e = await response.json(); errorMsg = e?.error?.message || ""; } catch (_) {}
      return { answer: classifyApiError(response.status, errorMsg), isError: true };
    }

    const data = await response.json();
    if (data.error) return { answer: classifyApiError(data.error.code || 0, data.error.message), isError: true };

    const answer = data.choices?.[0]?.message?.content?.trim() || "?";
    return { answer, isError: false };

  } catch (err) {
    console.error(err);
    return { answer: "Network error", isError: true };
  }
}

// Handle text-based ask from content script
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "ASK") return;
  askAI(msg.text, Boolean(msg.useContext)).then(sendResponse);
  return true; // async
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-listening" && command !== "toggle-context-listening") return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  await safeSend(tab.id, {
    type: "TOGGLE_LISTENING",
    useContext: command === "toggle-context-listening"
  });
});

// Context menu fallback (screenshot path)
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "askAI") return;
  if (isProcessing) return;
  isProcessing = true;

  const [{ result: cursorPos }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({ x: window._aiLastX ?? window.innerWidth / 2, y: window._aiLastY ?? window.innerHeight / 2 })
  }).catch(() => [{ result: null }]);

  await safeSend(tab.id, { type: "SHOW_LOADING", cursorPos });

  const text = info.selectionText?.trim();
  if (text) {
    const res = await askAI(text);
    await safeSend(tab.id, { type: "SHOW_ANSWER", ...res, cursorPos });
  }

  isProcessing = false;
});
