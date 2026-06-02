document.addEventListener("DOMContentLoaded", () => {
  const $ = id => document.getElementById(id);
  let pendingContext = null;
  let savedModel = "";

  const FALLBACK_MODELS = [
    { id: "openai/gpt-4o-mini", name: "OpenAI: GPT-4o Mini" },
    { id: "openai/gpt-4o", name: "OpenAI: GPT-4o" },
    { id: "anthropic/claude-3.5-sonnet", name: "Anthropic: Claude 3.5 Sonnet" },
    { id: "google/gemini-flash-1.5", name: "Google: Gemini Flash 1.5" },
    { id: "meta-llama/llama-3-8b-instruct", name: "Meta: Llama 3 8B Instruct" }
  ];

  function showStatus(text, color = "#5db87a") {
    const status = $("status");
    status.textContent = text;
    status.style.color = color;
    setTimeout(() => { status.textContent = ""; }, 2000);
  }

  function setDocStatus(name, text) {
    if (!text) {
      $("docStatus").textContent = "No document saved";
      return;
    }
    const kb = Math.ceil(text.length / 1024);
    $("docStatus").textContent = `${name || "Document"} saved (${kb} KB)`;
  }

  function isFreeModel(model) {
    const pricing = model.pricing || {};
    const hasPricing = pricing.prompt != null || pricing.completion != null;
    const prompt = Number(pricing.prompt || 0);
    const completion = Number(pricing.completion || 0);
    return model.id?.includes(":free") || (hasPricing && prompt === 0 && completion === 0);
  }

  function isVisionModel(model) {
    const inputModalities = model?.architecture?.input_modalities || [];
    return inputModalities.includes("image");
  }

  function modelLabel(model) {
    const name = model.name || model.id;
    const parts = [name];
    if (isVisionModel(model)) parts.push("vision");
    if (isFreeModel(model)) parts.push("free");
    return parts.length > 1 ? `${parts[0]} (${parts.slice(1).join(", ")})` : parts[0];
  }

  function setModelStatus(text, color = "#666") {
    $("modelStatus").textContent = text;
    $("modelStatus").style.color = color;
  }

  function makeOption(model) {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = modelLabel(model);
    option.title = model.id;
    return option;
  }

  function populateModels(models, source = "OpenRouter") {
    const select = $("model");
    const current = savedModel || select.value;
    const freeModels = models.filter(isFreeModel).sort((a, b) => modelLabel(a).localeCompare(modelLabel(b)));
    const paidModels = models.filter(m => !isFreeModel(m)).sort((a, b) => modelLabel(a).localeCompare(modelLabel(b)));

    select.innerHTML = "";

    if (freeModels.length) {
      const freeGroup = document.createElement("optgroup");
      freeGroup.label = "Free";
      freeModels.forEach(model => freeGroup.appendChild(makeOption(model)));
      select.appendChild(freeGroup);
    }

    if (paidModels.length) {
      const paidGroup = document.createElement("optgroup");
      paidGroup.label = "All Models";
      paidModels.forEach(model => paidGroup.appendChild(makeOption(model)));
      select.appendChild(paidGroup);
    }

    const custom = document.createElement("option");
    custom.value = "custom";
    custom.textContent = "Custom...";
    select.appendChild(custom);

    const exists = [...select.querySelectorAll("option")].some(option => option.value === current);
    if (current && exists) {
      select.value = current;
    } else if (current) {
      select.value = "custom";
      $("customModel").value = current;
      $("customModelWrap").style.display = "block";
    }

    setModelStatus(`${models.length} models loaded from ${source}`);
  }

  async function loadOpenRouterModels(forceRefresh = false) {
    setModelStatus("Loading models");

    if (!forceRefresh) {
      chrome.storage.local.get(["openRouterModels"], (s) => {
        if (Array.isArray(s.openRouterModels) && s.openRouterModels.length) {
          populateModels(s.openRouterModels, "cache");
        }
      });
    }

    try {
      const response = await fetch("https://openrouter.ai/api/v1/models?output_modalities=all");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      const models = Array.isArray(json.data) ? json.data : [];
      if (!models.length) throw new Error("No models returned");

      chrome.storage.local.set({ openRouterModels: models });
      populateModels(models);
    } catch (err) {
      chrome.storage.local.get(["openRouterModels"], (s) => {
        if (Array.isArray(s.openRouterModels) && s.openRouterModels.length) {
          populateModels(s.openRouterModels, "cache");
          setModelStatus("Using cached models", "#b0a8ff");
        } else {
          populateModels(FALLBACK_MODELS, "fallback");
          setModelStatus("Model fetch failed", "#ff6b6b");
        }
      });
    }
  }

  // Load saved settings
  chrome.storage.local.get(["apiKey", "apiUrl", "model", "contextName", "contextText"], (s) => {
    if (s.apiKey) $("apiKey").value = s.apiKey;
    if (s.apiUrl) $("apiUrl").value = s.apiUrl;
    setDocStatus(s.contextName, s.contextText);
    if (s.model) {
      savedModel = s.model;
    }
    loadOpenRouterModels();
  });

  $("model").addEventListener("change", () => {
    $("customModelWrap").style.display = $("model").value === "custom" ? "block" : "none";
  });

  $("refreshModels").addEventListener("click", () => {
    loadOpenRouterModels(true);
  });

  $("contextFile").addEventListener("change", () => {
    const file = $("contextFile").files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "").trim();
      if (!text) {
        pendingContext = null;
        showStatus("Empty document", "#ff6b6b");
        return;
      }

      pendingContext = {
        contextName: file.name,
        contextText: text
      };
      setDocStatus(file.name, text);
      showStatus("Doc ready");
    };
    reader.onerror = () => showStatus("Doc read failed", "#ff6b6b");
    reader.readAsText(file);
  });

  $("clearDoc").addEventListener("click", () => {
    pendingContext = { contextName: "", contextText: "" };
    $("contextFile").value = "";
    setDocStatus("", "");
    chrome.storage.local.remove(["contextName", "contextText"], () => {
      showStatus("Doc cleared");
    });
  });

  $("save").addEventListener("click", () => {
    const apiKey = $("apiKey").value.trim();
    const apiUrl = $("apiUrl").value.trim() || "https://openrouter.ai/api/v1/chat/completions";
    const modelSelect = $("model").value;
    const model = modelSelect === "custom" ? $("customModel").value.trim() : modelSelect;
    const status = $("status");

    if (!apiKey) {
      status.textContent = "⚠️ API key required";
      status.style.color = "#ff6b6b";
      return;
    }

    if (!model) {
      status.textContent = "Model required";
      status.style.color = "#ff6b6b";
      return;
    }

    if (apiKey.length < 8) {
      status.textContent = "⚠️ Key too short";
      status.style.color = "#ff6b6b";
      return;
    }

    const saved = { apiKey, apiUrl, model };
    if (pendingContext) {
      saved.contextName = pendingContext.contextName;
      saved.contextText = pendingContext.contextText;
    }

    chrome.storage.local.set(saved, () => {
      if (chrome.runtime.lastError) {
        status.textContent = "Save failed";
        status.style.color = "#ff6b6b";
        return;
      }
      pendingContext = null;
      showStatus("Saved");
    });
  });
});
