const GROKIPEDIA_PAGE_BASE = "https://grokipedia.com/page/";

function decodeWikiSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function wikiSlugFromPathname(pathname) {
  const match = pathname.match(/^\/wiki\/(.+)$/i);
  if (!match) {
    return null;
  }
  return decodeWikiSegment(match[1].replace(/\/$/, ""));
}

function grokipediaSlugFromPathname(pathname) {
  const match = pathname.match(/^\/page\/(.+)$/i);
  if (!match) {
    return null;
  }
  return decodeWikiSegment(match[1].replace(/\/$/, ""));
}

function grokipediaUrlForSlug(slug) {
  if (!slug) {
    return null;
  }
  const safe = slug
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${GROKIPEDIA_PAGE_BASE}${safe}`;
}

module.exports = {
  wikiSlugFromPathname,
  grokipediaSlugFromPathname,
  grokipediaUrlForSlug,
};