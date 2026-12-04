const fetch =
  global.fetch ??
  ((...args) =>
    import("node-fetch").then(({ default: fetch }) => fetch(...args)));

const { hashString } = require("../utils/hash");
const { resolveModel } = require("../constants/models");

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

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
  const content = message?.content;

  if (!content) {
    throw new Error("OpenRouter response did not include completion content");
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
