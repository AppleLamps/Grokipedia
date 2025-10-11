const HOSTNAME_REGEX = /^(?:[a-z0-9-]+\.)*wikipedia\.org$/i;

function sanitizeWikipediaUrl(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("URL must be a non-empty string");
  }

  let parsed;
  try {
    parsed = new URL(input.trim());
  } catch (error) {
    throw new Error("Invalid URL");
  }

  if (!HOSTNAME_REGEX.test(parsed.hostname)) {
    throw new Error("URL must be a Wikipedia article");
  }

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new Error("Unsupported protocol");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Authentication information is not allowed in URL");
  }

  const dangerousPath = /[<>"'`]/;
  if (dangerousPath.test(parsed.pathname)) {
    throw new Error("Invalid characters in URL path");
  }

  // Normalise by removing hash fragments
  parsed.hash = "";

  return parsed.toString();
}

module.exports = { sanitizeWikipediaUrl };
