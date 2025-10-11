const redactKeys = new Set(["Authorization", "OPENROUTER_API_KEY", "FIRECRAWL_API_KEY"]);

function redact(value) {
  if (!value) return value;
  if (typeof value !== "string") return value;
  if (value.length <= 8) return "[redacted]";
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

function logRequest(req, extra = {}) {
  const { method, originalUrl, ip } = req;
  const start = Date.now();
  const res = req.res;

  if (!res || typeof res.once !== "function") {
    return;
  }

  if (process.env.NODE_ENV === "test") {
    return;
  }

  res.once("finish", () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    const payload = {
      method,
      path: originalUrl,
      status,
      duration,
      ip,
      ...extra,
    };
    console.info("request", payload);
  });
}

function sanitizeHeaders(headers = {}) {
  const sanitized = {};
  for (const [key, value] of Object.entries(headers)) {
    sanitized[key] = redactKeys.has(key) ? redact(value) : value;
  }
  return sanitized;
}

module.exports = { logRequest, sanitizeHeaders };
