process.env.MIDDLE_OUT_THRESHOLD = "50";
process.env.RATE_LIMIT_MAX = "100";
process.env.RATE_LIMIT_WINDOW_MINUTES = "1";

const request = require("supertest");
const { PassThrough } = require("stream");

jest.mock("../services/article");
jest.mock("../services/openrouter", () => {
  const actual = jest.requireActual("../services/openrouter");
  return {
    ...actual,
    rewriteArticle: jest.fn(),
    streamArticle: jest.fn(),
  };
});

const {
  fetchSourceMarkdown,
  fetchLiveGrokipediaMarkdown,
} = require("../services/article");
const {
  rewriteArticle,
  streamArticle,
  buildMessages,
} = require("../services/openrouter");

const { app } = require("../server");

beforeEach(() => {
  jest.resetAllMocks();
  process.env.FIRECRAWL_API_KEY = "test-firecrawl";
  process.env.OPENROUTER_API_KEY = "test-openrouter";
  process.env.MIDDLE_OUT_THRESHOLD = "50";
  fetchLiveGrokipediaMarkdown.mockResolvedValue(null);
});

let consoleErrorSpy;

beforeAll(() => {
  consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  if (consoleErrorSpy) {
    consoleErrorSpy.mockRestore();
  }
});

describe("GET /api/config", () => {
  test("returns model list", async () => {
    const response = await request(app).get("/api/config").expect(200);
    expect(response.body.defaultModel).toBe("x-ai/grok-4.3");
    expect(Array.isArray(response.body.models)).toBe(true);
    expect(response.body.models.length).toBeGreaterThan(0);
  });
});

describe("POST /api/grokify", () => {
  test("returns rewritten content", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Title\nContent");
    rewriteArticle.mockResolvedValue({
      content: "Rewritten",
      usage: { total_tokens: 100 },
      annotations: [],
    });

    const response = await request(app)
      .post("/api/grokify")
      .send({ url: "https://en.wikipedia.org/wiki/Test" })
      .expect(200);

    expect(response.body.content).toBe("Rewritten");
    expect(response.body.original).toBe("# Title\nContent");
    expect(rewriteArticle).toHaveBeenCalledTimes(1);
  });

  test("rejects invalid URL", async () => {
    await request(app)
      .post("/api/grokify")
      .send({ url: "https://example.com/not-wiki" })
      .expect(400);
  });

  test("accepts Grokipedia URLs", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Grok\nLive article");
    rewriteArticle.mockResolvedValue({
      content: "Refined",
      usage: {},
      annotations: [],
    });

    const response = await request(app)
      .post("/api/grokify")
      .send({ url: "https://grokipedia.com/page/Elon_Musk" })
      .expect(200);

    expect(response.body.source).toBe("grokipedia");
    expect(response.body.content).toBe("Refined");
  });

  test("fetches live Grokipedia article when compareGrokipedia is enabled", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Wiki\nFrom Wikipedia");
    fetchLiveGrokipediaMarkdown.mockResolvedValue({
      url: "https://grokipedia.com/page/Test",
      markdown: "# Live\nFrom Grokipedia",
    });
    rewriteArticle.mockResolvedValue({
      content: "Rewritten",
      usage: {},
      annotations: [],
    });

    const response = await request(app)
      .post("/api/grokify")
      .send({
        url: "https://en.wikipedia.org/wiki/Test",
        settings: { compareGrokipedia: true },
      })
      .expect(200);

    expect(fetchLiveGrokipediaMarkdown).toHaveBeenCalledWith(
      "Test",
      "test-firecrawl"
    );
    expect(response.body.grokipediaLive?.markdown).toContain("From Grokipedia");
  });

  test("rejects missing URL", async () => {
    await request(app)
      .post("/api/grokify")
      .send({})
      .expect(400, { error: "Missing url in request body" });
  });

  test("rejects URL with unsupported protocol", async () => {
    await request(app)
      .post("/api/grokify")
      .send({ url: "ftp://en.wikipedia.org/wiki/Test" })
      .expect(400);
  });

  test("enables structured output", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Heading\nContent");
    const structuredPayload = {
      rewritten_markdown: "**Structured**",
      flagged_biases: ["Bias"],
      missing_context: [],
      confidence_notes: "High confidence",
    };

    rewriteArticle.mockResolvedValue({
      content: JSON.stringify(structuredPayload),
      usage: { total_tokens: 120 },
      annotations: [],
    });

    const response = await request(app)
      .post("/api/grokify")
      .send({
        url: "https://en.wikipedia.org/wiki/Test",
        settings: { structuredOutput: { enabled: true } },
      })
      .expect(200);

    expect(response.body.structured).toEqual(structuredPayload);
    expect(response.body.original).toContain("# Heading");
    const options = rewriteArticle.mock.calls[0][3];
    expect(options.response_format).toBeDefined();
  });

  test("adds middle-out transform automatically", async () => {
    const largeMarkdown = "# Heading\n" + "A".repeat(200);
    fetchSourceMarkdown.mockResolvedValue(largeMarkdown);
    rewriteArticle.mockResolvedValue({
      content: "Result",
      usage: {},
      annotations: [],
    });

    await request(app)
      .post("/api/grokify")
      .send({ url: "https://en.wikipedia.org/wiki/Test" })
      .expect(200);

    const options = rewriteArticle.mock.calls[0][3];
    expect(options.transforms).toContain("middle-out");
  });

  test("handles tool call follow-up", async () => {
    const markdown = "# Overview\nIntro\n## History\nDetails";
    fetchSourceMarkdown.mockResolvedValue(markdown);

    const toolCall = {
      id: "call-1",
      type: "function",
      function: { name: "lookup_section", arguments: JSON.stringify({ heading: "History" }) },
    };

    rewriteArticle
      .mockResolvedValueOnce({
        content: "",
        usage: { total_tokens: 10 },
        annotations: [],
        toolCalls: [toolCall],
        raw: { choices: [{ message: { tool_calls: [toolCall] } }] },
      })
      .mockResolvedValueOnce({
        content: "Final content",
        usage: { total_tokens: 20 },
        annotations: [],
      });

    const response = await request(app)
      .post("/api/grokify")
      .send({
        url: "https://en.wikipedia.org/wiki/Test",
        settings: { tooling: { enabled: true } },
      })
      .expect(200);

    expect(rewriteArticle).toHaveBeenCalledTimes(2);
    expect(response.body.toolResults).toHaveLength(1);
    expect(response.body.content).toBe("Final content");
  });

  test("streams SSE payload", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Heading\nBody");
    const stream = new PassThrough();
    streamArticle.mockResolvedValue({ body: stream });

    const requestPromise = request(app)
      .post("/api/grokify")
      .send({
        url: "https://en.wikipedia.org/wiki/Test",
        stream: true,
      });

    stream.write('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n');
    stream.end();

    const response = await requestPromise.expect(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    expect(response.text).toContain("data: {\"choices\":[{\"delta\":{\"content\":\"Hello\"}}]}");
  });

  test("handles streaming error gracefully", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Heading\nBody");
    const stream = new PassThrough();
    stream.on("error", () => {});
    streamArticle.mockResolvedValue({ body: stream });

    const requestPromise = request(app)
      .post("/api/grokify")
      .send({
        url: "https://en.wikipedia.org/wiki/Test",
        stream: true,
      })
      .expect(200);

    stream.write('data: {"choices":[{"delta":{"content":"Hi"}}]}' + "\n\n");
    stream.destroy(new Error("boom"));

    const response = await requestPromise;
    expect(response.text).toContain('data: {"error":"Streaming interrupted"}');
  });

  test("returns server error when Firecrawl fails", async () => {
    fetchSourceMarkdown.mockRejectedValue(new Error("Firecrawl unavailable"));

    const response = await request(app)
      .post("/api/grokify")
      .send({ url: "https://en.wikipedia.org/wiki/Test" })
      .expect(500);

    expect(response.body.error).toBe("Firecrawl unavailable");
  });

  test("falls back when structured payload is not JSON", async () => {
    fetchSourceMarkdown.mockResolvedValue("# Heading\nBody");
    rewriteArticle.mockResolvedValue({
      content: "Not JSON",
      usage: { total_tokens: 1 },
      annotations: [],
    });

    const response = await request(app)
      .post("/api/grokify")
      .send({
        url: "https://en.wikipedia.org/wiki/Test",
        settings: { structuredOutput: { enabled: true } },
      })
      .expect(200);

    expect(response.body.structured).toBeNull();
    expect(response.body.content).toBe("Not JSON");
  });
});
