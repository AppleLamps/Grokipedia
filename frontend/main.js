const form = document.getElementById("grokify-form");
const urlInput = document.getElementById("url");
const statusEl = document.getElementById("status");
const resultEl = document.getElementById("result");
const metricsEl = document.getElementById("metrics");
const biasesEl = document.getElementById("biases");
const contextEl = document.getElementById("context");
const toolsEl = document.getElementById("tools");
const citationsEl = document.getElementById("citations");
const metricsPanel = document.getElementById("metrics-panel");
const biasesPanel = document.getElementById("biases-panel");
const contextPanel = document.getElementById("context-panel");
const toolsPanel = document.getElementById("tools-panel");
const citationsPanel = document.getElementById("citations-panel");
const readingTimeEl = document.getElementById("reading-time");
const copyBtn = document.getElementById("copy-btn");
const diffToggle = document.getElementById("diff-toggle");
const submitBtn = document.getElementById("submit-btn");
const cancelBtn = document.getElementById("cancel-btn");
const sampleButton = document.getElementById("sample-button");
const sampleGrokButton = document.getElementById("sample-grok-button");
const modelSelect = document.getElementById("model-select");
const compareGrokToggle = document.getElementById("compare-grok-toggle");
const grokipediaLiveEl = document.getElementById("grokipedia-live");
const grokipediaLivePanel = document.getElementById("grokipedia-live-panel");
const urlErrorEl = document.getElementById("url-error");
const dependentGroups = document.querySelectorAll(".dependent");

const STORAGE_KEY = "grokipedia-settings-v1";
const COPY_BUTTON_LABEL = "Copy markdown";
const COPIED_BUTTON_LABEL = "Copied!";

function statusClass(type) {
  if (!type) return "";
  return `status--${type}`;
}

cancelBtn.disabled = true;

const streamToggle = document.getElementById("stream-toggle");
const cacheToggle = document.getElementById("cache-toggle");
const middleOutToggle = document.getElementById("middleout-toggle");
const structuredToggle = document.getElementById("structured-toggle");
const webToggle = document.getElementById("web-toggle");
const toolingToggle = document.getElementById("tooling-toggle");

const temperatureInput = document.getElementById("temperature");
const topPInput = document.getElementById("top-p");
const maxTokensInput = document.getElementById("max-tokens");
const webMaxInput = document.getElementById("web-max");
const webEngineSelect = document.getElementById("web-engine");
const webModeSelect = document.getElementById("web-mode");
const temperatureValue = document.getElementById("temperature-value");
const topPValue = document.getElementById("top-p-value");

let activeController = null;
let statusTimers = [];
let copyResetTimer = null;
let currentMarkdown = "";
let hasReceivedContent = false;
let originalMarkdown = "";
let grokipediaLiveMarkdown = "";
let grokipediaLiveUrl = "";

function resetInsights() {
  metricsEl.innerHTML = "<span class=\"empty-state\">Usage metrics will appear after a run.</span>";
  biasesEl.innerHTML = "<span class=\"empty-state\">Bias insights will appear here.</span>";
  contextEl.innerHTML = "<span class=\"empty-state\">Additional context will appear here.</span>";
  toolsEl.innerHTML = "<span class=\"empty-state\">Tool activity will appear here.</span>";
  citationsEl.innerHTML = "<span class=\"empty-state\">Citations will appear here.</span>";
  if (grokipediaLiveEl) {
    grokipediaLiveEl.innerHTML =
      "<span class=\"empty-state\">Enable “Fetch live Grokipedia page” for Wikipedia URLs to compare with grokipedia.com.</span>";
  }
  if (grokipediaLivePanel) grokipediaLivePanel.open = false;
  if (metricsPanel) metricsPanel.open = true;
  if (biasesPanel) biasesPanel.open = true;
  if (contextPanel) contextPanel.open = true;
  if (toolsPanel) toolsPanel.open = false;
  if (citationsPanel) citationsPanel.open = true;
  if (readingTimeEl) {
    readingTimeEl.hidden = true;
    readingTimeEl.textContent = "~0 min read";
  }
}

resetInsights();

function toggleDependentGroups() {
  dependentGroups.forEach((group) => {
    const toggle = document.getElementById(group.dataset.dependent);
    if (!toggle) return;
    group.classList.toggle("hidden", !toggle.checked);
  });
}

function persistSettings() {
  const payload = {
    stream: streamToggle.checked,
    enablePromptCaching: cacheToggle.checked,
    useMiddleOut: middleOutToggle.checked,
    structuredOutput: structuredToggle.checked,
    webSearchEnabled: webToggle.checked,
    toolingEnabled: toolingToggle.checked,
    temperature: temperatureInput.value || "",
    top_p: topPInput.value || "",
    max_tokens: maxTokensInput.value || "",
    web_max: webMaxInput.value || "",
    web_engine: webEngineSelect.value,
    web_mode: webModeSelect.value,
    model: modelSelect?.value || "",
    compareGrokipedia: compareGrokToggle?.checked || false,
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn("Unable to persist settings", error);
  }
}

function restoreSettings() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      toggleDependentGroups();
      return;
    }
    const data = JSON.parse(stored);
    if (typeof data !== "object" || data === null) {
      toggleDependentGroups();
      return;
    }

    streamToggle.checked = Boolean(data.stream);
    cacheToggle.checked = Boolean(data.enablePromptCaching);
    middleOutToggle.checked = data.useMiddleOut !== false;
    structuredToggle.checked = Boolean(data.structuredOutput);
    webToggle.checked = Boolean(data.webSearchEnabled);
    toolingToggle.checked = Boolean(data.toolingEnabled);

    temperatureInput.value =
      data.temperature !== undefined && data.temperature !== ""
        ? data.temperature
        : temperatureInput.dataset.default ?? temperatureInput.value;
    topPInput.value =
      data.top_p !== undefined && data.top_p !== ""
        ? data.top_p
        : topPInput.dataset.default ?? topPInput.value;
    maxTokensInput.value = data.max_tokens ?? "";
    webMaxInput.value = data.web_max ?? "";
    if (data.web_engine !== undefined) {
      webEngineSelect.value = data.web_engine;
    }
    if (data.web_mode !== undefined) {
      webModeSelect.value = data.web_mode;
    }
    if (modelSelect && data.model) {
      modelSelect.value = data.model;
    }
    if (compareGrokToggle) {
      compareGrokToggle.checked = Boolean(data.compareGrokipedia);
    }
    updateSliderOutput(temperatureInput, temperatureValue);
    updateSliderOutput(topPInput, topPValue);
  } catch (error) {
    console.warn("Unable to restore settings", error);
  }

  toggleDependentGroups();
}

function addSettingsListeners() {
  [
    streamToggle,
    cacheToggle,
    middleOutToggle,
    structuredToggle,
    webToggle,
    toolingToggle,
    compareGrokToggle,
  ].forEach((toggle) => {
    if (!toggle) return;
    toggle.addEventListener("change", () => {
      toggleDependentGroups();
      persistSettings();
    });
  });

  [temperatureInput, topPInput].forEach((slider) => {
    slider.addEventListener("input", () => {
      updateSliderOutput(
        slider,
        slider === temperatureInput ? temperatureValue : topPValue
      );
      persistSettings();
    });
  });

  [maxTokensInput, webMaxInput, webEngineSelect, webModeSelect, modelSelect].forEach(
    (control) => {
      if (!control) return;
      control.addEventListener("input", persistSettings);
      control.addEventListener("change", persistSettings);
    }
  );
}

async function loadApiConfig() {
  if (!modelSelect) return;
  try {
    const response = await fetch("/api/config");
    if (!response.ok) return;
    const config = await response.json();
    if (!Array.isArray(config.models) || !config.models.length) return;

    const previous = modelSelect.value;
    modelSelect.innerHTML = "";
    config.models.forEach((entry) => {
      const option = document.createElement("option");
      option.value = entry.id;
      option.textContent = entry.label || entry.id;
      modelSelect.appendChild(option);
    });

  const stored = localStorage.getItem(STORAGE_KEY);
  let storedModel;
  if (stored) {
    try {
      storedModel = JSON.parse(stored)?.model;
    } catch {
      storedModel = undefined;
    }
  }

    if (storedModel && [...modelSelect.options].some((o) => o.value === storedModel)) {
      modelSelect.value = storedModel;
    } else if (config.defaultModel) {
      modelSelect.value = config.defaultModel;
    } else if (previous) {
      modelSelect.value = previous;
    }
  } catch (error) {
    console.warn("Unable to load API config", error);
  }
}

restoreSettings();
addSettingsListeners();
loadApiConfig();
updateSliderOutput(temperatureInput, temperatureValue);
updateSliderOutput(topPInput, topPValue);

function syncComposerSubmit() {
  if (!submitBtn || !urlInput) return;
  const value = urlInput.value.trim();
  const valid = Boolean(value) && isValidArticleUrl(value);
  submitBtn.disabled = !valid;
}

if (sampleButton) {
  sampleButton.addEventListener("click", () => {
    urlInput.value = "https://en.wikipedia.org/wiki/Elon_Musk";
    urlInput.focus();
    syncComposerSubmit();
    showUrlError("");
  });
}

if (sampleGrokButton) {
  sampleGrokButton.addEventListener("click", () => {
    urlInput.value = "https://grokipedia.com/page/United_States";
    urlInput.focus();
    syncComposerSubmit();
    showUrlError("");
  });
}

if (copyBtn) {
  copyBtn.textContent = COPY_BUTTON_LABEL;
  copyBtn.disabled = true;
  copyBtn.addEventListener("click", handleCopyClick);
}

if (diffToggle) {
  diffToggle.addEventListener("change", () => {
    if (diffToggle.checked) {
      renderDiffView();
    } else {
      renderMarkdown(currentMarkdown);
    }
  });
}

[biasesEl, contextEl].forEach((container) => {
  if (!container) return;
  container.addEventListener("mouseover", handleHighlightEnter, true);
  container.addEventListener("mouseout", handleHighlightLeave, true);
  container.addEventListener("focusin", handleHighlightEnter, true);
  container.addEventListener("focusout", handleHighlightLeave, true);
  container.addEventListener("click", handleHighlightClick, true);
});

function gatherSettings() {
  const settings = {
    enablePromptCaching: cacheToggle.checked,
    useMiddleOut: middleOutToggle.checked,
    structuredOutput: { enabled: structuredToggle.checked },
    webSearch: {
      enabled: webToggle.checked,
      maxResults: parseInteger(webMaxInput.value),
      engine: webEngineSelect.value || undefined,
      mode: webModeSelect.value,
    },
    tooling: {
      enabled: toolingToggle.checked,
    },
    compareGrokipedia: Boolean(compareGrokToggle?.checked),
  };

  if (modelSelect?.value) {
    settings.model = modelSelect.value;
  }

  const temperature = parseSliderValue(temperatureInput);
  if (!Number.isNaN(temperature)) settings.temperature = temperature;

  const topP = parseSliderValue(topPInput);
  if (!Number.isNaN(topP)) settings.top_p = topP;

  const maxTokens = parseInteger(maxTokensInput.value);
  if (!Number.isNaN(maxTokens)) settings.max_tokens = maxTokens;

  return settings;
}

function parseInteger(value) {
  if (!value) return NaN;
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? NaN : parsed;
}

function parseSliderValue(slider) {
  if (!slider) return NaN;
  const value = parseFloat(slider.value);
  if (Number.isNaN(value)) return NaN;
  const defaultValue = parseFloat(slider.dataset.default ?? "NaN");
  if (!Number.isNaN(defaultValue) && Math.abs(value - defaultValue) < 0.0001) {
    return NaN;
  }
  return value;
}

function formatSliderValue(slider) {
  if (!slider) return "";
  const step = slider.step || "1";
  const decimals = step.includes(".") ? step.split(".")[1].length : 0;
  const numeric = Number(slider.value);
  if (Number.isNaN(numeric)) {
    return slider.value || "";
  }
  return numeric.toFixed(decimals);
}

function updateSliderOutput(slider, output) {
  if (!slider || !output) return;
  output.textContent = formatSliderValue(slider);
}

async function handleSubmit(event) {
  event.preventDefault();

  if (activeController) {
    activeController.abort();
    activeController = null;
  }

  const url = urlInput.value.trim();
  if (!url) {
    showUrlError("Please enter an article URL.");
    setStatus("", "info");
    return;
  }

  if (!isValidArticleUrl(url)) {
    showUrlError("URL must be a Wikipedia (/wiki/...) or Grokipedia (/page/...) article.");
    setStatus("", "info");
    return;
  }

  showUrlError("");

  document.getElementById("workspace")?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });

  resetInsights();
  setResult("");
  delete resultEl.dataset.rawMarkdown;
  currentMarkdown = "";
  originalMarkdown = "";
  grokipediaLiveMarkdown = "";
  grokipediaLiveUrl = "";
  hasReceivedContent = false;
  setCopyAvailability(false);
  if (diffToggle) {
    diffToggle.checked = false;
  }
  showSkeleton();
  startStatusSequence();
  setLoading(true);
  resultEl.classList.remove("streaming");

  const stream = streamToggle.checked;
  const settings = gatherSettings();
  const controller = new AbortController();
  activeController = controller;

  try {
    if (stream) {
      resultEl.classList.add("streaming");
      await streamRequest({ url, settings, signal: controller.signal });
    } else {
      await standardRequest({ url, settings, signal: controller.signal });
    }
    clearStatusTimers();
    setStatus("Rewriting complete", "success");
  } catch (error) {
    hideSkeleton();
    if (controller.signal.aborted) {
      clearStatusTimers();
      setStatus("Request cancelled.", "info");
    } else {
      console.error(error);
      setStatus(error.message || "Something went wrong", "error");
    }
  } finally {
    if (activeController === controller) {
      activeController = null;
    }
    clearStatusTimers();
    setLoading(false);
    resultEl.classList.remove("streaming");
  }
}

async function standardRequest({ url, settings, signal }) {
  const response = await makeGrokifyRequest({ url, settings, stream: false, signal });
  const data = await parseJsonResponse(response);
  originalMarkdown = data.original || "";
  advanceToGenerationPhase();
  renderArticle(data);
}

async function streamRequest({ url, settings, signal }) {
  const response = await makeGrokifyRequest({ url, settings, stream: true, signal });

  if (!response.body) {
    throw new Error("Streaming is not supported in this browser.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let finalMessage = null;
  let usage = null;
  let annotations = null;
  let toolResults = [];
  let doneStreaming = false;
  let initialOriginal = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, boundary).trim();
      buffer = buffer.slice(boundary + 2);

      if (!rawEvent) continue;
      const payload = parseSSEEvent(rawEvent);
      if (!payload) continue;

      if (payload === "[DONE]") {
        doneStreaming = true;
        break;
      }

      try {
        const data = JSON.parse(payload);
        if (data.original && initialOriginal === null) {
          initialOriginal = data.original;
        }
        const choice = data.choices?.[0];
        if (choice?.delta?.content) {
          appendContent(choice.delta.content);
        }
        if (choice?.message?.content) {
          appendContent(choice.message.content);
        }
        if (choice?.message) {
          finalMessage = choice.message;
        }
        if (data.usage) {
          usage = data.usage;
          renderUsage(usage);
        }
        if (choice?.message?.annotations) {
          annotations = choice.message.annotations;
          renderCitations(annotations);
        }
        if (choice?.message?.tool_results) {
          toolResults = choice.message.tool_results;
        }
      } catch (error) {
        console.warn("Failed to parse SSE payload", error);
      }
    }

    if (doneStreaming) {
      break;
    }
  }

  if (finalMessage?.content) {
    const structured = maybeRenderStructured(finalMessage.content);
    if (!structured) {
      renderMarkdown(finalMessage.content);
    }
  }

  if (initialOriginal !== null) {
    originalMarkdown = initialOriginal;
  }

  if (usage) {
    renderUsage(usage);
  }
  if (annotations) {
    renderCitations(annotations);
  }
  if (toolResults?.length) {
    renderToolResults(toolResults);
  }
}

async function makeGrokifyRequest({ url, settings, stream, signal }) {
  let response;
  try {
    response = await fetch("/api/grokify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, stream, settings }),
      signal,
    });
  } catch (error) {
    throw new Error("Network error while contacting Grokipedia.");
  }

  if (!response.ok) {
    const payload = await safeJson(response);
    const message = payload?.error || `${response.status} ${response.statusText}`;
    throw new Error(message || "Failed to reach Grokipedia backend.");
  }

  return response;
}

async function parseJsonResponse(response) {
  const payload = await safeJson(response);
  if (!payload) {
    throw new Error("Received empty response from server.");
  }
  return payload;
}

async function safeJson(response) {
  if (!response) return null;
  try {
    const clone = response.clone();
    return await clone.json();
  } catch (error) {
    return null;
  }
}

function isValidArticleUrl(value) {
  try {
    const parsed = new URL(value);
    if (/wikipedia\.org$/i.test(parsed.hostname)) {
      return /^\/wiki\/.+/i.test(parsed.pathname);
    }
    if (/^(?:www\.)?grokipedia\.com$/i.test(parsed.hostname)) {
      return /^\/page\/.+/i.test(parsed.pathname);
    }
    return false;
  } catch (error) {
    return false;
  }
}

function parseSSEEvent(eventText) {
  if (eventText.startsWith(":")) return null;
  if (eventText.startsWith("data:")) {
    return eventText.slice(5).trim();
  }
  return eventText.trim();
}

function appendContent(chunk) {
  if (!chunk) return;
  const existing = resultEl.dataset.rawMarkdown || "";
  const updated = existing + chunk;
  resultEl.dataset.rawMarkdown = updated;
  currentMarkdown = updated;
  advanceToGenerationPhase();
  renderMarkdown(updated);
  setCopyAvailability(Boolean(updated.trim()));
}

function renderArticle(data) {
  const content = data.content ?? "";
  const structured = data.structured ?? null;
  originalMarkdown = data.original || originalMarkdown;
  if (structured) {
    renderStructured(structured);
  } else {
    renderMarkdown(content);
  }

  if (data.usage) {
    renderUsage(data.usage);
  }
  if (data.annotations) {
    renderCitations(data.annotations);
  }
  if (data.toolResults?.length) {
    renderToolResults(data.toolResults);
  }
  renderGrokipediaLive(data);
}

function renderGrokipediaLive(data) {
  if (!grokipediaLiveEl) return;

  const live = data?.grokipediaLive;
  grokipediaLiveMarkdown = live?.markdown || "";
  grokipediaLiveUrl =
    live?.url || data?.grokipediaPageUrl || "";

  if (!grokipediaLiveMarkdown) {
    grokipediaLiveEl.innerHTML =
      "<span class=\"empty-state\">No live Grokipedia article was found for this topic (or fetch was disabled).</span>";
    if (grokipediaLivePanel) grokipediaLivePanel.open = false;
    return;
  }

  const preview = grokipediaLiveMarkdown.trim().slice(0, 480);
  const link = grokipediaLiveUrl
    ? `<p><a href="${grokipediaLiveUrl}" target="_blank" rel="noopener noreferrer">Open on grokipedia.com</a></p>`
    : "";
  grokipediaLiveEl.innerHTML = `${link}<pre class="live-preview">${escapeHtml(preview)}${
    grokipediaLiveMarkdown.length > 480 ? "…" : ""
  }</pre><p class="hint">Live article text from grokipedia.com for side-by-side reference.</p>`;
  if (grokipediaLivePanel) grokipediaLivePanel.open = true;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderStructured(structured) {
  const markdown = structured.rewritten_markdown || structured.content || "";
  renderMarkdown(markdown);

  const biasEntries = Array.isArray(structured.flagged_biases)
    ? structured.flagged_biases.map((text, index) => ({
        id: `highlight-bias-${index}`,
        text,
      }))
    : [];

  const contextEntries = Array.isArray(structured.missing_context)
    ? structured.missing_context.map((text, index) => ({
        id: `highlight-context-${index}`,
        text,
      }))
    : [];

  if (biasEntries.length) {
    biasesEl.innerHTML = renderHighlightList("Flagged biases", biasEntries);
    if (biasesPanel) biasesPanel.open = true;
  } else {
    biasesEl.innerHTML = "<span class=\"empty-state\">No biases flagged.</span>";
    if (biasesPanel) biasesPanel.open = false;
  }

  if (contextEntries.length) {
    contextEl.innerHTML = renderHighlightList("Added context", contextEntries);
    if (contextPanel) contextPanel.open = true;
  } else {
    contextEl.innerHTML = "<span class=\"empty-state\">No additional context noted.</span>";
    if (contextPanel) contextPanel.open = false;
  }

  if (structured.confidence_notes) {
    contextEl.innerHTML += `<p><strong>Confidence notes:</strong> ${structured.confidence_notes}</p>`;
    if (contextPanel) contextPanel.open = true;
  }

  applyHighlights([...biasEntries, ...contextEntries]);
}

function renderUsage(usage) {
  if (!usage) {
    metricsEl.innerHTML = "<span class=\"empty-state\">No usage data.</span>";
    return;
  }

  const {
    prompt_tokens,
    completion_tokens,
    cached_tokens,
    total_tokens,
    cost,
    cache_discount,
  } = usage;

  const discount = Number(cache_discount ?? 0);
  const credits = Number(cost ?? 0);

  metricsEl.innerHTML = `
    <span>Prompt tokens: ${prompt_tokens ?? 0}</span>
    <span>Completion tokens: ${completion_tokens ?? 0}</span>
    <span>Total tokens: ${total_tokens ?? 0}</span>
    <span>Cached tokens: ${cached_tokens ?? 0}</span>
    <span>Cache discount: ${discount.toFixed(4)}</span>
    <span>Approx cost: ${credits.toFixed(4)} credits</span>
  `;
  if (metricsPanel) metricsPanel.open = true;
}

function renderCitations(annotations) {
  if (!Array.isArray(annotations) || !annotations.length) {
    citationsEl.innerHTML = "<span class=\"empty-state\">No citations provided.</span>";
    if (citationsPanel) citationsPanel.open = false;
    return;
  }

  const items = annotations
    .map((annotation) => {
      const title = annotation?.title || annotation?.url || "Source";
      const url = annotation?.url || "#";
      return `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${title}</a></li>`;
    })
    .join("");

  citationsEl.innerHTML = `<h3>Citations</h3><ul>${items}</ul>`;
  if (citationsPanel) citationsPanel.open = true;
}

function renderToolResults(results) {
  if (!Array.isArray(results) || !results.length) {
    toolsEl.innerHTML = "<span class=\"empty-state\">No tool calls were executed.</span>";
    if (toolsPanel) toolsPanel.open = false;
    return;
  }

  const list = results
    .map((result) => `<li><pre>${escapeHtml(String(result.content || ""))}</pre></li>`)
    .join("");
  toolsEl.innerHTML = `<h3>Tool responses</h3><ul>${list}</ul>`;
  if (toolsPanel) toolsPanel.open = true;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function maybeRenderStructured(content) {
  try {
    const parsed = JSON.parse(content);
    renderStructured(parsed);
    return parsed;
  } catch (error) {
    renderMarkdown(content);
    return null;
  }
}

function renderMarkdown(markdown) {
  if (diffToggle?.checked) {
    renderDiffView();
    return;
  }
  hideSkeleton();
  const rawHtml = markdown ? marked.parse(markdown) : "";
  const sanitized = window.DOMPurify
    ? DOMPurify.sanitize(rawHtml, { USE_PROFILES: { html: true } })
    : rawHtml;
  resultEl.innerHTML = sanitized;
  resultEl.dataset.rawMarkdown = markdown || "";
  currentMarkdown = markdown || "";
  updateReadingTime(markdown || "");
  generateTableOfContents();
  setCopyAvailability(Boolean((markdown || "").trim()));
}

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = "";
  if (message) {
    statusEl.classList.add(statusClass(type) || "status--info");
  }
}

function setResult(html) {
  resultEl.innerHTML = html;
}

function setLoading(isLoading) {
  cancelBtn.disabled = !isLoading;
  form.querySelectorAll("input, select, button").forEach((element) => {
    if (element === cancelBtn || element === submitBtn) return;
    element.disabled = isLoading;
  });
  if (isLoading) {
    submitBtn.disabled = true;
  } else {
    syncComposerSubmit();
  }
}

cancelBtn.addEventListener("click", () => {
  if (activeController) {
    activeController.abort();
    activeController = null;
    setStatus("Request cancelled.", "info");
    clearStatusTimers();
    hideSkeleton();
    resultEl.classList.remove("streaming");
    setLoading(false);
  }
});
 
function showUrlError(message) {
  if (!urlErrorEl) return;
  urlErrorEl.textContent = message;
}

urlInput.addEventListener("input", () => {
  if (!urlInput.value.trim()) {
    showUrlError("");
  }
  syncComposerSubmit();
});

syncComposerSubmit();

form.addEventListener("submit", handleSubmit);

function setCopyAvailability(enabled) {
  if (!copyBtn) return;
  copyBtn.disabled = !enabled;
  if (!enabled) {
    copyBtn.textContent = COPY_BUTTON_LABEL;
  }
}

async function handleCopyClick() {
  if (!copyBtn || !currentMarkdown) return;
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      throw new Error("Clipboard API not available");
    }
    await navigator.clipboard.writeText(currentMarkdown);
    copyBtn.textContent = COPIED_BUTTON_LABEL;
    clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copyBtn.textContent = COPY_BUTTON_LABEL;
    }, 2000);
  } catch (error) {
    console.error("Clipboard copy failed", error);
    setStatus("Copy to clipboard failed. Please try again.", "error");
  }
}

function buildSkeletonMarkup() {
  return `
    <div class="loading-skeleton">
      <div class="skeleton-block title"></div>
      <div class="skeleton-block wide"></div>
      <div class="skeleton-block medium"></div>
      <div class="skeleton-block wide"></div>
      <div class="skeleton-block medium"></div>
      <div class="skeleton-block short"></div>
    </div>
  `;
}

function renderDiffView() {
  if (!diffToggle?.checked) {
    renderMarkdown(currentMarkdown);
    return;
  }

  hideSkeleton();
  if (!originalMarkdown) {
    resultEl.innerHTML = '<div class="empty-state">Original article unavailable for comparison.</div>';
    return;
  }

  const dmp = new diff_match_patch();
  const diff = dmp.diff_main(originalMarkdown, currentMarkdown || "");
  dmp.diff_cleanupSemantic(diff);
  const diffHtml = dmp.diff_prettyHtml(diff);

  const originalHtml = marked.parse(originalMarkdown);
  const sanitizedOriginal = window.DOMPurify
    ? DOMPurify.sanitize(originalHtml, { USE_PROFILES: { html: true } })
    : originalHtml;

  const diffContainer = document.createElement("div");
  diffContainer.className = "diff-container";
  diffContainer.innerHTML = `
    <div class="diff-pane">
      <h3>Original article</h3>
      <div class="diff-legend"><span class="removed"><strong>Removed</strong></span></div>
      <div class="diff-original">${sanitizedOriginal}</div>
    </div>
    <div class="diff-pane">
      <h3>Rewritten article (diff)</h3>
      <div class="diff-legend">
        <span class="removed"><strong>Removed</strong></span>
        <span class="added"><strong>Added</strong></span>
      </div>
      <pre class="diff-output">${diffHtml}</pre>
    </div>
  `;

  resultEl.innerHTML = "";
  resultEl.appendChild(diffContainer);
}

function showSkeleton() {
  if (resultEl.dataset.skeleton === "true") return;
  resultEl.dataset.skeleton = "true";
  resultEl.classList.add("result-loading");
  resultEl.innerHTML = buildSkeletonMarkup();
}

function hideSkeleton() {
  if (resultEl.dataset.skeleton !== "true") return;
  delete resultEl.dataset.skeleton;
  resultEl.classList.remove("result-loading");
  resultEl.innerHTML = "";
}

function startStatusSequence() {
  clearStatusTimers();
  setStatus("Fetching article…", "info");
  statusTimers.push(
    setTimeout(() => setStatus("Analyzing article content…", "info"), 2000)
  );
  statusTimers.push(
    setTimeout(() => setStatus("Generating rewritten text…", "info"), 4000)
  );
}

function clearStatusTimers() {
  statusTimers.forEach((timer) => clearTimeout(timer));
  statusTimers = [];
}

function advanceToGenerationPhase() {
  if (hasReceivedContent) return;
  hasReceivedContent = true;
  clearStatusTimers();
  setStatus("Generating rewritten text…", "info");
}

function updateReadingTime(markdown) {
  if (!readingTimeEl) return;
  const words = countWords(markdown);
  if (!words) {
    readingTimeEl.hidden = true;
    readingTimeEl.textContent = "~0 min read";
    return;
  }
  const minutes = Math.max(1, Math.ceil(words / 225));
  readingTimeEl.hidden = false;
  readingTimeEl.textContent = `~${minutes} min read`;
}

function countWords(markdown) {
  if (!markdown) return 0;
  const text = markdown
    .replace(/`{1,3}[^`]*`{1,3}/g, " ")
    .replace(/[>*_#\-[\]]/g, " ")
    .replace(/https?:\/\/\S+/g, " ");
  const parts = text.trim().split(/\s+/);
  return parts.filter(Boolean).length;
}

function generateTableOfContents() {
  const existing = resultEl.querySelector(".toc");
  if (existing) {
    existing.remove();
  }

  const headings = Array.from(resultEl.querySelectorAll("h2, h3"));
  if (!headings.length) return;

  const items = headings
    .map((heading, index) => {
      const text = heading.textContent?.trim();
      if (!text) return null;
      const level = heading.tagName.toLowerCase();
      const id = heading.id || `section-${index}`;
      heading.id = id;
      return { id, text, level };
    })
    .filter(Boolean);

  if (items.length < 2) return;

  const toc = document.createElement("nav");
  toc.className = "toc";
  const headingEl = document.createElement("strong");
  headingEl.textContent = "Table of contents";
  toc.appendChild(headingEl);

  const list = document.createElement("ol");
  items.forEach((item) => {
    const li = document.createElement("li");
    li.classList.add(`toc-level-${item.level}`);
    const link = document.createElement("a");
    link.href = `#${item.id}`;
    link.textContent = item.text;
    li.appendChild(link);
    list.appendChild(li);
  });

  toc.appendChild(list);
  resultEl.prepend(toc);
}

function renderHighlightList(title, entries) {
  const items = entries
    .map(({ id, text }) => `<li data-highlight-id="${id}" tabindex="0">${text}</li>`)
    .join("");
  return `<h3>${title}</h3><ul>${items}</ul>`;
}

function applyHighlights(entries) {
  if (!entries?.length) return;
  const applied = new Set();
  entries.forEach(({ id, text }) => {
    if (wrapHighlightText(resultEl, text, id)) {
      applied.add(id);
    }
  });

  entries.forEach(({ id }) => {
    if (applied.has(id)) return;
    const item = document.querySelector(`[data-highlight-id="${id}"]`);
    if (item) {
      item.removeAttribute("data-highlight-id");
      item.removeAttribute("tabindex");
    }
  });
}

function wrapHighlightText(root, phrase, id) {
  if (!root || !phrase) return false;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node?.textContent) continue;
    const parentElement = node.parentElement;
    if (parentElement && parentElement.closest(".toc")) {
      continue;
    }
    const index = node.textContent.indexOf(phrase);
    if (index === -1) continue;

    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + phrase.length);
    const span = document.createElement("span");
    span.className = "highlight-target";
    span.id = id;
    try {
      range.surroundContents(span);
      return true;
    } catch (error) {
      console.warn("Failed to apply highlight", error);
      return false;
    }
  }
  return false;
}

function handleHighlightEnter(event) {
  const item = event.target.closest("li[data-highlight-id]");
  if (!item) return;
  activateHighlight(item.dataset.highlightId);
}

function handleHighlightLeave(event) {
  const item = event.target.closest("li[data-highlight-id]");
  if (!item) return;
  deactivateHighlight(item.dataset.highlightId);
}

function handleHighlightClick(event) {
  const item = event.target.closest("li[data-highlight-id]");
  if (!item) return;
  const { highlightId } = item.dataset;
  const target = document.getElementById(highlightId);
  if (!target) return;
  activateHighlight(highlightId);
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => deactivateHighlight(highlightId), 1200);
}

function activateHighlight(id) {
  if (!id) return;
  const target = document.getElementById(id);
  if (target) {
    target.classList.add("highlight");
  }
}

function deactivateHighlight(id) {
  if (!id) return;
  const target = document.getElementById(id);
  if (target) {
    target.classList.remove("highlight");
  }
}
