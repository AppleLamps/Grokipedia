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
const submitBtn = document.getElementById("submit-btn");
const cancelBtn = document.getElementById("cancel-btn");
const sampleButton = document.getElementById("sample-button");
const urlErrorEl = document.getElementById("url-error");
const dependentGroups = document.querySelectorAll(".dependent");

const STORAGE_KEY = "grokipedia-settings-v1";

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

let activeController = null;

function resetInsights() {
  metricsEl.innerHTML = "<span class=\"empty-state\">Usage metrics will appear after a run.</span>";
  biasesEl.innerHTML = "<span class=\"empty-state\">Bias insights will appear here.</span>";
  contextEl.innerHTML = "<span class=\"empty-state\">Additional context will appear here.</span>";
  toolsEl.innerHTML = "<span class=\"empty-state\">Tool activity will appear here.</span>";
  citationsEl.innerHTML = "<span class=\"empty-state\">Citations will appear here.</span>";
  if (metricsPanel) metricsPanel.open = true;
  if (biasesPanel) biasesPanel.open = true;
  if (contextPanel) contextPanel.open = true;
  if (toolsPanel) toolsPanel.open = false;
  if (citationsPanel) citationsPanel.open = true;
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

    temperatureInput.value = data.temperature ?? "";
    topPInput.value = data.top_p ?? "";
    maxTokensInput.value = data.max_tokens ?? "";
    webMaxInput.value = data.web_max ?? "";
    if (data.web_engine !== undefined) {
      webEngineSelect.value = data.web_engine;
    }
    if (data.web_mode !== undefined) {
      webModeSelect.value = data.web_mode;
    }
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
  ].forEach((toggle) => {
    toggle.addEventListener("change", () => {
      toggleDependentGroups();
      persistSettings();
    });
  });

  [
    temperatureInput,
    topPInput,
    maxTokensInput,
    webMaxInput,
    webEngineSelect,
    webModeSelect,
  ].forEach((control) => {
    control.addEventListener("input", persistSettings);
    control.addEventListener("change", persistSettings);
  });
}

restoreSettings();
addSettingsListeners();

if (sampleButton) {
  sampleButton.addEventListener("click", () => {
    urlInput.value = "https://en.wikipedia.org/wiki/Elon_Musk";
    urlInput.focus();
  });
}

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
  };

  const temperature = parseFloat(temperatureInput.value);
  if (!Number.isNaN(temperature)) settings.temperature = temperature;

  const topP = parseFloat(topPInput.value);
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

async function handleSubmit(event) {
  event.preventDefault();

  if (activeController) {
    activeController.abort();
    activeController = null;
  }

  const url = urlInput.value.trim();
  if (!url) {
    showUrlError("Please enter a Wikipedia URL.");
    setStatus("", "info");
    return;
  }

  if (!isValidWikipediaUrl(url)) {
    showUrlError("URL must point to a Wikipedia article.");
    setStatus("", "info");
    return;
  }

  showUrlError("");

  resetInsights();
  setStatus("Rewriting article…", "info");
  setResult("");
  delete resultEl.dataset.rawStream;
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
    setStatus("Rewriting complete", "success");
  } catch (error) {
    if (controller.signal.aborted) {
      setStatus("Request cancelled.", "info");
    } else {
      console.error(error);
      setStatus(error.message || "Something went wrong", "error");
    }
  } finally {
    if (activeController === controller) {
      activeController = null;
    }
    setLoading(false);
    resultEl.classList.remove("streaming");
  }
}

async function standardRequest({ url, settings, signal }) {
  const response = await makeGrokifyRequest({ url, settings, stream: false, signal });
  const data = await parseJsonResponse(response);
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

function isValidWikipediaUrl(value) {
  try {
    const parsed = new URL(value);
    return /wikipedia\.org$/i.test(parsed.hostname);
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
  const existing = resultEl.dataset.rawStream || "";
  const updated = existing + chunk;
  resultEl.dataset.rawStream = updated;
  renderMarkdown(updated);
}

function renderArticle(data) {
  const content = data.content ?? "";
  const structured = data.structured ?? null;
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
}

function renderStructured(structured) {
  const markdown = structured.rewritten_markdown || structured.content || "";
  renderMarkdown(markdown);

  if (Array.isArray(structured.flagged_biases) && structured.flagged_biases.length) {
    biasesEl.innerHTML = renderList("Flagged biases", structured.flagged_biases);
    if (biasesPanel) biasesPanel.open = true;
  } else {
    biasesEl.innerHTML = "<span class=\"empty-state\">No biases flagged.</span>";
    if (biasesPanel) biasesPanel.open = false;
  }

  if (Array.isArray(structured.missing_context) && structured.missing_context.length) {
    contextEl.innerHTML = renderList("Added context", structured.missing_context);
    if (contextPanel) contextPanel.open = true;
  } else {
    contextEl.innerHTML = "<span class=\"empty-state\">No additional context noted.</span>";
    if (contextPanel) contextPanel.open = false;
  }

  if (structured.confidence_notes) {
    contextEl.innerHTML += `<p><strong>Confidence notes:</strong> ${structured.confidence_notes}</p>`;
    if (contextPanel) contextPanel.open = true;
  }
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

function renderList(title, items) {
  const list = items.map((item) => `<li>${item}</li>`).join("");
  return `<h3>${title}</h3><ul>${list}</ul>`;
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
  const rawHtml = markdown ? marked.parse(markdown) : "";
  const sanitized = window.DOMPurify
    ? DOMPurify.sanitize(rawHtml, { USE_PROFILES: { html: true } })
    : rawHtml;
  resultEl.innerHTML = sanitized;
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
  submitBtn.disabled = isLoading;
  cancelBtn.disabled = !isLoading;
  form.querySelectorAll("input, select, button").forEach((element) => {
    if (element === cancelBtn) return;
    element.disabled = isLoading;
  });
  cancelBtn.disabled = !isLoading;
}

cancelBtn.addEventListener("click", () => {
  if (activeController) {
    activeController.abort();
    activeController = null;
    setStatus("Request cancelled.", "info");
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
});

form.addEventListener("submit", handleSubmit);
