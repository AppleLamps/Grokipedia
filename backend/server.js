const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const rateLimit = require("express-rate-limit");
const { PassThrough } = require("stream");
const {
  fetchSourceMarkdown,
  fetchLiveGrokipediaMarkdown,
} = require("./services/article");
const {
  rewriteArticle,
  streamArticle,
  buildMessages,
} = require("./services/openrouter");
const { getMasterPrompt } = require("./constants/masterPrompt");
const {
  resolveModel,
  SUPPORTED_MODELS,
  DEFAULT_MODEL,
} = require("./constants/models");
const { logRequest } = require("./utils/logger");
const { hashString } = require("./utils/hash");
const { parseArticleUrl } = require("./utils/validation");
const { grokipediaUrlForSlug } = require("./utils/articleSlug");

dotenv.config();

const MIDDLE_OUT_THRESHOLD = (() => {
  const raw = process.env.MIDDLE_OUT_THRESHOLD;
  if (!raw) {
    console.warn(
      "MIDDLE_OUT_THRESHOLD is not defined in environment. Defaulting to 20000."
    );
    return 20000;
  }
  const value = Number(raw);
  if (Number.isNaN(value) || value <= 0) {
    console.warn(
      "MIDDLE_OUT_THRESHOLD environment variable is invalid. Defaulting to 20000."
    );
    return 20000;
  }
  return value;
})();
const RATE_LIMIT_WINDOW_MINUTES = Number(
  process.env.RATE_LIMIT_WINDOW_MINUTES || 1
);
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 30);

const lookupSectionTool = {
  type: "function",
  function: {
    name: "lookup_section",
    description:
      "Retrieve a section of the source article markdown by heading title or index.",
    parameters: {
      type: "object",
      properties: {
        heading: {
          type: "string",
          description: "Heading text to locate (case insensitive)",
        },
        section_index: {
          type: "integer",
          minimum: 0,
          description:
            "Index of the heading to retrieve if heading text is unknown",
        },
        include_children: {
          type: "boolean",
          description: "Whether to include subsections of the heading",
          default: true,
        },
      },
      additionalProperties: false,
    },
  },
};

function extractSections(markdown) {
  const lines = markdown.split(/\r?\n/);
  const sections = [];
  let current = { heading: "", level: 0, content: [] };

  const headingRegex = /^(#{1,6})\s+(.*)$/;

  for (const line of lines) {
    const match = line.match(headingRegex);
    if (match) {
      if (current.heading || current.content.length) {
        sections.push({ ...current, content: current.content.join("\n") });
      }
      const level = match[1].length;
      const heading = match[2].trim();
      current = { heading, level, content: [] };
    } else {
      current.content.push(line);
    }
  }

  if (current.heading || current.content.length) {
    sections.push({ ...current, content: current.content.join("\n") });
  }

  return sections;
}

function findSectionText(markdown, { heading, section_index, include_children }) {
  const sections = extractSections(markdown);
  if (!sections.length) {
    return markdown;
  }

  let target;

  if (typeof heading === "string" && heading.trim()) {
    target = sections.find(
      (section) => section.heading.toLowerCase() === heading.trim().toLowerCase()
    );
  }

  if (!target && typeof section_index === "number") {
    target = sections[section_index];
  }

  if (!target) {
    return null;
  }

  const headingPrefix = `#${"".padStart(Math.max(target.level - 1, 0), "#")}`;

  if (!include_children) {
    return `${headingPrefix} ${target.heading}\n${target.content}`.trim();
  }

  const targetIndex = sections.indexOf(target);
  const subsequent = sections.slice(targetIndex + 1);
  const childContent = [];
  for (const section of subsequent) {
    if (section.level <= target.level) {
      break;
    }
    childContent.push(`#${"".padStart(section.level - 1, "#")} ${section.heading}`);
    if (section.content) {
      childContent.push(section.content);
    }
  }

  return [
    `${headingPrefix} ${target.heading}`.trim(),
    target.content,
    ...childContent,
  ]
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.use(
  rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
    max: RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use((req, _res, next) => {
  logRequest(req);
  next();
});

function buildStructuredResponseFormat() {
  return {
    type: "json_schema",
    json_schema: {
      name: "grokipedia_output",
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["rewritten_markdown"],
        properties: {
          rewritten_markdown: {
            type: "string",
            description: "Neutral rewritten article in markdown format",
          },
          flagged_biases: {
            type: "array",
            description: "List of biased framings detected in the source",
            items: { type: "string" },
          },
          missing_context: {
            type: "array",
            description: "Context or facts added to correct half-truths",
            items: { type: "string" },
          },
          confidence_notes: {
            type: "string",
            description: "Model confidence assessment and caveats",
          },
        },
      },
      strict: true,
    },
  };
}

function accumulateUsage(base = {}, addition = {}) {
  return {
    prompt_tokens: (base.prompt_tokens || 0) + (addition.prompt_tokens || 0),
    completion_tokens:
      (base.completion_tokens || 0) + (addition.completion_tokens || 0),
    total_tokens: (base.total_tokens || 0) + (addition.total_tokens || 0),
    reasoning_tokens:
      (base.reasoning_tokens || 0) + (addition.reasoning_tokens || 0),
    cached_tokens: (base.cached_tokens || 0) + (addition.cached_tokens || 0),
    cache_discount:
      (base.cache_discount || 0) + (addition.cache_discount || 0),
    cost: (base.cost || 0) + (addition.cost || 0),
  };
}

async function processToolCalls({
  toolCalls,
  markdown,
  openrouterKey,
  prompt,
  model,
  baseOptions,
  enablePromptCaching,
}) {
  if (!toolCalls?.length) {
    return null;
  }

  const cacheKey = enablePromptCaching
    ? hashString(`${resolveModel(model)}::${prompt}`)
    : undefined;

  const messages = buildMessages({
    prompt,
    markdown,
    enablePromptCaching,
    cacheKey,
  });

  const toolResults = [];

  const assistantMessage = {
    role: "assistant",
    content: null,
    tool_calls: toolCalls,
  };
  messages.push(assistantMessage);

  for (const call of toolCalls) {
    if (call.type !== "function" || call.function?.name !== "lookup_section") {
      continue;
    }

    let args = {};
    try {
      args = JSON.parse(call.function.arguments || "{}");
    } catch (error) {
      args = {};
    }

    const section = findSectionText(markdown, {
      heading: args.heading,
      section_index: args.section_index,
      include_children:
        typeof args.include_children === "boolean" ? args.include_children : true,
    });

    const toolContent =
      section ||
      "Section not found. Provide a valid heading or section_index.";

    const toolMessage = {
      role: "tool",
      tool_call_id: call.id,
      content: toolContent,
    };
    messages.push(toolMessage);
    toolResults.push({ id: call.id, content: toolContent });
  }

  const followUp = await rewriteArticle(markdown, openrouterKey, prompt, {
    ...baseOptions,
    messages,
    enablePromptCaching,
  });

  if (!followUp) {
    return null;
  }

  return {
    response: followUp,
    toolResults,
  };
}

app.post("/api/grokify", async (req, res) => {
  try {
    const { url, stream = false, settings = {} } = req.body || {};

    if (!url) {
      return res.status(400).json({ error: "Missing url in request body" });
    }

    let articleMeta;
    try {
      articleMeta = parseArticleUrl(url);
    } catch (error) {
      return res.status(400).json({ error: error.message || "Invalid URL" });
    }

    const firecrawlKey = process.env.FIRECRAWL_API_KEY;
    const openrouterKey = process.env.OPENROUTER_API_KEY;

    const masterPrompt = getMasterPrompt(articleMeta.source);

    const markdown = await fetchSourceMarkdown(articleMeta.url, firecrawlKey);

    const {
      model,
      temperature,
      top_p,
      max_tokens,
      enablePromptCaching = false,
      useMiddleOut = false,
      transforms = [],
      webSearch = {},
      structuredOutput = {},
      tooling = {},
      compareGrokipedia = false,
    } = settings;

    const transformsToUse = Array.isArray(transforms) ? [...transforms] : [];
    const autoMiddleOut =
      useMiddleOut || markdown.length > MIDDLE_OUT_THRESHOLD;
    if (autoMiddleOut && !transformsToUse.includes("middle-out")) {
      transformsToUse.push("middle-out");
    }

    let selectedModel = resolveModel(model);

    let grokipediaLive = null;
    if (
      compareGrokipedia &&
      articleMeta.source === "wikipedia" &&
      articleMeta.slug
    ) {
      grokipediaLive = await fetchLiveGrokipediaMarkdown(
        articleMeta.slug,
        firecrawlKey
      );
    }
    const plugins = [];

    if (webSearch?.enabled) {
      if (webSearch.mode === "online") {
        if (!selectedModel.endsWith(":online")) {
          selectedModel = `${selectedModel}:online`;
        }
      } else {
        const plugin = { id: "web" };
        if (webSearch.maxResults) {
          plugin.max_results = webSearch.maxResults;
        }
        if (webSearch.engine) {
          plugin.engine = webSearch.engine;
        }
        plugins.push(plugin);
      }
    }

    const response_format = structuredOutput?.enabled
      ? buildStructuredResponseFormat()
      : undefined;

    const tools = [];
    if (tooling?.enabled) {
      tools.push(lookupSectionTool);
    }

    const baseOptions = {
      model: selectedModel,
      enablePromptCaching,
      response_format,
      transforms: transformsToUse.length ? transformsToUse : undefined,
      plugins,
      temperature,
      top_p,
      max_tokens,
      usage: { include: true },
      tools,
      tool_choice: tooling?.tool_choice || (tooling?.enabled ? "auto" : undefined),
      parallel_tool_calls: tooling?.parallel_tool_calls,
    };

    if (stream) {
      const controller = new AbortController();
      req.on("close", () => controller.abort());

      try {
        const { body } = await streamArticle(
          markdown,
          openrouterKey,
          masterPrompt,
          {
            ...baseOptions,
            signal: controller.signal,
          }
        );

        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        if (typeof res.flushHeaders === "function") {
          res.flushHeaders();
        }

        const stream = new PassThrough();
        stream.pipe(res);
        let streamError;
        try {
          for await (const chunk of body) {
            stream.write(chunk);
          }
        } catch (chunkError) {
          streamError = chunkError;
          stream.write(
            `data: ${JSON.stringify({ error: "Streaming interrupted" })}\n\n`
          );
        } finally {
          stream.write("data: [DONE]\n\n");
          stream.end();
        }
        if (streamError) {
          console.error("Streaming loop error", streamError);
        }
        return;
      } catch (error) {
        if (controller.signal.aborted) {
          return res.end();
        }
        throw error;
      }
    }

    const firstResponse = await rewriteArticle(
      markdown,
      openrouterKey,
      masterPrompt,
      baseOptions
    );

    let finalResponse = firstResponse;
    let usage = firstResponse.usage || {};
    let annotations = firstResponse.annotations;
    let toolResults = [];

    if (tooling?.enabled && firstResponse.toolCalls?.length) {
      const followUp = await processToolCalls({
        toolCalls: firstResponse.toolCalls,
        markdown,
        openrouterKey,
        prompt: masterPrompt,
        model: selectedModel,
        baseOptions,
        enablePromptCaching,
      });

      if (followUp?.response) {
        finalResponse = followUp.response;
        usage = accumulateUsage(usage, followUp.response.usage || {});
        annotations = followUp.response.annotations;
        toolResults = followUp.toolResults;
      }
    }

    let content = finalResponse.content;
    let structured = null;

    if (response_format) {
      try {
        const parsed = JSON.parse(content);
        structured = parsed;
        content = parsed.rewritten_markdown || "";
      } catch (error) {
        // leave as-is if parse fails
      }
    }

    return res.json({
      content,
      usage,
      annotations,
      structured,
      transforms: transformsToUse,
      toolResults,
      original: markdown,
      source: articleMeta.source,
      slug: articleMeta.slug,
      grokipediaPageUrl: grokipediaUrlForSlug(articleMeta.slug),
      grokipediaLive,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected server error";
    console.error("/api/grokify error", error);
    return res.status(500).json({ error: message });
  }
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/config", (_req, res) => {
  res.json({
    defaultModel: DEFAULT_MODEL,
    models: SUPPORTED_MODELS,
  });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

module.exports = { app };
