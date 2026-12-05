const fetch =
  global.fetch ??
  ((...args) =>
    import("node-fetch").then(({ default: fetch }) => fetch(...args)));

const FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v2/scrape";

async function fetchArticleMarkdown(url, apiKey, options = {}) {
  if (!apiKey) {
    throw new Error("Missing Firecrawl API key");
  }

  const { onlyMainContent = true, timeout = 90000 } = options;

  const response = await fetch(FIRECRAWL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      url,
      formats: ["markdown"],
      onlyMainContent,
      timeout,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Firecrawl request failed with status ${response.status}: ${errorText}`
    );
  }

  const result = await response.json();

  if (result?.success === false) {
    throw new Error(result.error || "Firecrawl scrape failed");
  }

  const markdown = result?.data?.markdown;

  if (!markdown) {
    throw new Error("Firecrawl response did not include markdown content");
  }

  return markdown;
}

module.exports = { fetchArticleMarkdown };