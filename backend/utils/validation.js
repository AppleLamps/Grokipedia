const {
  wikiSlugFromPathname,
  grokipediaSlugFromPathname,
} = require("./articleSlug");

const WIKIPEDIA_HOST_REGEX = /^(?:[a-z0-9-]+\.)*wikipedia\.org$/i;
const GROKIPEDIA_HOST_REGEX = /^(?:www\.)?grokipedia\.com$/i;

function parseArticleUrl(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("URL must be a non-empty string");
  }

  let parsed;
  try {
    parsed = new URL(input.trim());
  } catch {
    throw new Error("Invalid URL");
  }

  if (!["https:", "http:"].includes(parsed.protocol)) {
    throw new Error("Unsupported protocol");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Authentication information is not allowed in URL");
  }

  const dangerousPath = /[<>"'`]/;
  if (dangerousPath.test(parsed.pathname)) {
    throw new Error("Invalid characters in URL path");
  }

  parsed.hash = "";

  let source;
  let slug;

  if (WIKIPEDIA_HOST_REGEX.test(parsed.hostname)) {
    source = "wikipedia";
    slug = wikiSlugFromPathname(parsed.pathname);
    if (!slug) {
      throw new Error("URL must point to a Wikipedia article (/wiki/...)");
    }
  } else if (GROKIPEDIA_HOST_REGEX.test(parsed.hostname)) {
    source = "grokipedia";
    slug = grokipediaSlugFromPathname(parsed.pathname);
    if (!slug) {
      throw new Error("URL must point to a Grokipedia page (/page/...)");
    }
  } else {
    throw new Error(
      "URL must be a Wikipedia or Grokipedia article (wikipedia.org or grokipedia.com)"
    );
  }

  return {
    url: parsed.toString(),
    source,
    slug,
  };
}

/** @deprecated use parseArticleUrl */
function sanitizeWikipediaUrl(input) {
  return parseArticleUrl(input).url;
}

module.exports = { parseArticleUrl, sanitizeWikipediaUrl };