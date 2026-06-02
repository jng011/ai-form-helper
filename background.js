let isProcessing = false;
let creatingOffscreenDocument = null;
const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";
const MAX_CONTEXT_CHARS = 60000;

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

async function hasOffscreenDocument() {
  if (chrome.offscreen?.hasDocument) {
    return await chrome.offscreen.hasDocument();
  }

  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH)]
    });
    return contexts.length > 0;
  }

  return false;
}

async function ensureOffscreenDocument() {
  if (await hasOffscreenDocument()) return;
  if (creatingOffscreenDocument) {
    await creatingOffscreenDocument;
    return;
  }

  creatingOffscreenDocument = chrome.offscreen.createDocument({
    url: OFFSCREEN_DOCUMENT_PATH,
    reasons: ["DISPLAY_MEDIA"],
    justification: "Capture a user-selected screen for screenshot-based AI analysis."
  });

  try {
    await creatingOffscreenDocument;
  } finally {
    creatingOffscreenDocument = null;
  }
}

function chooseDesktopMedia(sources) {
  return new Promise((resolve) => {
    chrome.desktopCapture.chooseDesktopMedia(sources, (streamId, options) => {
      resolve({ streamId, options });
    });
  });
}

async function captureScreenImage() {
  await ensureOffscreenDocument();

  const { streamId } = await chooseDesktopMedia(["screen"]);
  if (!streamId) return null;

  const response = await chrome.runtime.sendMessage({
    type: "CAPTURE_SCREENSHOT",
    streamId
  });

  if (!response?.dataUrl) {
    throw new Error(response?.error || "Failed to capture screen");
  }

  return response.dataUrl;
}

function supportsImageInput(modelId, models = []) {
  const model = models.find((entry) => entry.id === modelId);
  const inputModalities = model?.architecture?.input_modalities || [];
  if (inputModalities.includes("image")) return true;

  return [
    "openai/gpt-4o",
    "openai/gpt-4.1",
    "anthropic/claude-3.5-sonnet",
    "anthropic/claude-3.7-sonnet",
    "google/gemini",
    "qwen/qwen2.5-vl",
    "llama-3.2-vision"
  ].some((needle) => modelId.includes(needle));
}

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

async function askAI({ text = "", useContext = false, imageDataUrl = null } = {}) {
  const settings = await chrome.storage.local.get(["apiKey", "apiUrl", "model", "contextName", "contextText", "openRouterModels"]);
  const apiKey = settings.apiKey || "";
  const apiUrl = settings.apiUrl || "https://openrouter.ai/api/v1/chat/completions";
  const model = settings.model || "openai/gpt-4o-mini";
  const contextText = settings.contextText || "";
  const contextName = settings.contextName || "reference document";
  const openRouterModels = Array.isArray(settings.openRouterModels) ? settings.openRouterModels : [];

  if (!apiKey) return { answer: "No key set", isError: true };
  if (useContext && !contextText) return { answer: "No doc set", isError: true };
  if (imageDataUrl && !supportsImageInput(model, openRouterModels)) {
    return { answer: "Choose a vision model", isError: true };
  }

  const looksValid = apiKey.length > 10 && /^[a-zA-Z0-9\-_.]+$/.test(apiKey);
  if (!looksValid) return { answer: "Malformed key", isError: true };

  const systemPrompt = imageDataUrl
    ? useContext
      ? `Answer using the screenshot and reference document when it helps.
- Prefer the reference document over general knowledge.
- Keep the answer minimal.
- If the screenshot shows a multiple-choice question, reply with only the letter unless context clearly requires more.`
      : `Answer the visible screenshot with the smallest useful answer.
- If the screenshot shows a multiple-choice question, reply with only the letter.
- If the screenshot shows a short question, reply with only the answer.
- Never explain unless the screenshot explicitly asks for an explanation.`
    : useContext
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

  const userContent = imageDataUrl
    ? [
        ...(useContext ? [{
          type: "text",
          text: `Reference document (${contextName}):
${contextText.slice(0, MAX_CONTEXT_CHARS)}

Use the screenshot together with this reference when answering.`
        }] : [{
          type: "text",
          text: "Read the screenshot and answer the most relevant visible question."
        }]),
        {
          type: "image_url",
          image_url: { url: imageDataUrl }
        }
      ]
    : useContext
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
        max_tokens: imageDataUrl ? 80 : (useContext ? 60 : 20),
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
  if (msg.type === "ASK") {
    askAI({ text: msg.text, useContext: Boolean(msg.useContext) }).then(sendResponse);
    return true;
  }
  if (msg.type === "CAPTURE_SCREENSHOT") {
    // Offscreen document replies directly to this message.
    return;
  }
  return true; // async
});

chrome.commands.onCommand.addListener(async (command) => {
  if (
    command !== "toggle-listening" &&
    command !== "toggle-context-listening" &&
    command !== "capture-screen" &&
    command !== "capture-screen-context"
  ) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  if (command === "capture-screen" || command === "capture-screen-context") {
    if (isProcessing) return;
    isProcessing = true;
    const useContext = command === "capture-screen-context";

    const [{ result: cursorPos }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({ x: window._aiLastX ?? window.innerWidth / 2, y: window._aiLastY ?? window.innerHeight / 2 })
    }).catch(() => [{ result: null }]);

    await safeSend(tab.id, { type: "SHOW_LOADING", cursorPos });

    try {
      const imageDataUrl = await captureScreenImage();
      if (!imageDataUrl) {
        await safeSend(tab.id, { type: "CLEAR_UI" });
        isProcessing = false;
        return;
      }

      const res = await askAI({ imageDataUrl, useContext });
      await safeSend(tab.id, { type: "SHOW_ANSWER", ...res, cursorPos });
    } catch (err) {
      console.error(err);
      await safeSend(tab.id, { type: "SHOW_ANSWER", answer: "Screen capture failed", isError: true, cursorPos });
    }

    isProcessing = false;
    return;
  }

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
