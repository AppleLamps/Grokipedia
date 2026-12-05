const fetch =
  global.fetch ??
  ((...args) =>
    import("node-fetch").then(({ default: fetch }) => fetch(...args)));

const { hashString } = require("../utils/hash");
const { resolveModel } = require("../constants/models");

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

function extractAssistantText(message) {
  if (!message) {
    return "";
  }
  const { content } = message;
  if (typeof content === "string" && content.trim()) {
    return content;
  }
  if (Array.isArray(content)) {
    const text = content
      .filter((part) => part?.type === "text" && part.text)
      .map((part) => part.text)
      .join("");
    if (text.trim()) {
      return text;
    }
  }
  return "";
}

function buildMessages({ prompt, markdown, enablePromptCaching, cacheKey }) {
  const messages = [];

  if (enablePromptCaching) {
    messages.push({
      role: "system",
      content: [
        {
          type: "text",
          text: prompt,
          cache_control: { type: "ephemeral" },
        },
      ],
    });
  } else {
    messages.push({ role: "system", content: prompt });
  }

  const userContent = enablePromptCaching
    ? [
        {
          type: "text",
          text: markdown,
          ...(cacheKey ? { cache_control: { type: "ephemeral" } } : {}),
        },
      ]
    : markdown;

  messages.push({ role: "user", content: userContent });

  return messages;
}

function buildRequestBody({
  markdown,
  prompt,
  model,
  enablePromptCaching,
  cacheKey,
  options = {},
}) {
  const {
    temperature,
    top_p,
    max_tokens,
    transforms,
    response_format,
    plugins,
    usage,
    messages,
    tools,
    tool_choice,
    parallel_tool_calls,
  } = options;

  const body = {
    model: resolveModel(model),
    messages:
      messages ??
      buildMessages({
        prompt,
        markdown,
        enablePromptCaching,
        cacheKey,
      }),
    usage: usage ?? { include: true },
  };

  if (typeof temperature === "number") body.temperature = temperature;
  if (typeof top_p === "number") body.top_p = top_p;
  if (typeof max_tokens === "number") body.max_tokens = max_tokens;
  if (Array.isArray(transforms) && transforms.length) body.transforms = transforms;
  if (response_format) body.response_format = response_format;
  if (Array.isArray(plugins) && plugins.length) body.plugins = plugins;
  if (Array.isArray(tools) && tools.length) body.tools = tools;
  if (tool_choice) body.tool_choice = tool_choice;
  if (typeof parallel_tool_calls === "boolean")
    body.parallel_tool_calls = parallel_tool_calls;

  if (enablePromptCaching && cacheKey) {
    body.metadata = { ...(body.metadata || {}), cache_key: cacheKey };
  }

  return body;
}

async function rewriteArticle(markdown, apiKey, prompt, options = {}) {
  if (!apiKey) {
    throw new Error("Missing OpenRouter API key");
  }

  if (!prompt) {
    throw new Error("Missing system prompt for rewrite");
  }

  const {
    model,
    enablePromptCaching,
    response_format,
    transforms,
    plugins,
    temperature,
    top_p,
    max_tokens,
    usage,
    messages,
    tools,
    tool_choice,
    parallel_tool_calls,
  } = options;

  const cacheKey = enablePromptCaching
    ? hashString(`${resolveModel(model)}::${prompt}`)
    : undefined;

  const body = buildRequestBody({
    markdown,
    prompt,
    model,
    enablePromptCaching,
    cacheKey,
    options: {
      temperature,
      top_p,
      max_tokens,
      transforms,
      response_format,
      plugins,
      usage,
      messages,
      tools,
      tool_choice,
      parallel_tool_calls,
    },
  });

  const response = await fetch(OPENROUTER_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": "https://grokipedia.local",
      "X-Title": "Grokipedia",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `OpenRouter request failed with status ${response.status}: ${errorText}`
    );
  }

  const result = await response.json();
  const message = result?.choices?.[0]?.message;
  const content = extractAssistantText(message);

  if (!content) {
    const reasoningTokens =
      result?.usage?.completion_tokens_details?.reasoning_tokens ?? 0;
    const hint =
      reasoningTokens > 0
        ? " The model spent the completion budget on reasoning; increase max_tokens (4096+ for Grok 4.7) or switch to Grok 4.3."
        : "";
    throw new Error(
      `OpenRouter response did not include completion content.${hint}`
    );
  }
  const toolCalls = message?.tool_calls;

  return {
    content,
    usage: result?.usage,
    annotations: message?.annotations,
    raw: result,
    toolCalls,
    cacheKey,
  };
}

async function streamArticle(markdown, apiKey, prompt, options = {}) {
  if (!apiKey) {
    throw new Error("Missing OpenRouter API key");
  }

  if (!prompt) {
    throw new Error("Missing system prompt for rewrite");
  }

  const {
    model,
    enablePromptCaching,
    response_format,
    transforms,
    plugins,
    temperature,
    top_p,
    max_tokens,
    usage,
    messages,
    tools,
    tool_choice,
    parallel_tool_calls,
    signal,
  } = options;

  const cacheKey = enablePromptCaching
    ? hashString(`${resolveModel(model)}::${prompt}`)
    : undefined;

  const body = buildRequestBody({
    markdown,
    prompt,
    model,
    enablePromptCaching,
    cacheKey,
    options: {
      temperature,
      top_p,
      max_tokens,
      transforms,
      response_format,
      plugins,
      usage,
      messages,
      tools,
      tool_choice,
      parallel_tool_calls,
    },
  });

  body.stream = true;

  const response = await fetch(OPENROUTER_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": "https://grokipedia.local",
      "X-Title": "Grokipedia",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `OpenRouter request failed with status ${response.status}: ${errorText}`
    );
  }

  return { body: response.body, cacheKey };
}

module.exports = { rewriteArticle, streamArticle, buildMessages };
