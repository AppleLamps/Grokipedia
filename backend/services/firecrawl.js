const fetch =
  global.fetch ??
  ((...args) =>
    import("node-fetch").then(({ default: fetch }) => fetch(...args)));

const FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v2/scrape";

async function fetchArticleMarkdown(url, apiKey) {
  if (!apiKey) {
    throw new Error("Missing Firecrawl API key");
  }

  const response = await fetch(FIRECRAWL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      url,
      pageOptions: { onlyMainContent: true },
      formats: ["markdown"],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Firecrawl request failed with status ${response.status}: ${errorText}`
    );
  }

  const result = await response.json();
  const markdown = result?.data?.markdown;

  if (!markdown) {
    throw new Error("Firecrawl response did not include markdown content");
  }

  return markdown;
}

module.exports = { fetchArticleMarkdown };
