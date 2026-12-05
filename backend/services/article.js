const { grokipediaUrlForSlug } = require("../utils/articleSlug");
const { fetchArticleMarkdown } = require("./firecrawl");

async function fetchSourceMarkdown(url, firecrawlKey) {
  return fetchArticleMarkdown(url, firecrawlKey);
}

/**
 * Best-effort fetch of the live Grokipedia article for a wiki-style slug.
 * Returns null when the page is missing or scraping yields no body.
 */
async function fetchLiveGrokipediaMarkdown(slug, firecrawlKey) {
  const pageUrl = grokipediaUrlForSlug(slug);
  if (!pageUrl || !firecrawlKey) {
    return null;
  }

  try {
    const markdown = await fetchArticleMarkdown(pageUrl, firecrawlKey, {
      timeout: 120000,
    });
    if (!markdown || markdown.trim().length < 80) {
      return null;
    }
    return { url: pageUrl, markdown };
  } catch (error) {
    console.warn("Live Grokipedia fetch skipped:", error.message);
    return null;
  }
}

module.exports = { fetchSourceMarkdown, fetchLiveGrokipediaMarkdown };