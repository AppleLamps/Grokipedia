# Grokipedia

Grokipedia is a proof-of-concept app for experimenting with Grok-powered encyclopedia writing. It rewrites **Wikipedia** articles or refines existing **[grokipedia.com](https://grokipedia.com)** pages using OpenRouter (default model: `x-ai/grok-4.3`) while fetching source HTML through Firecrawl.

Since this project was last updated, xAI shipped Grokipedia as a live product (millions of articles, reader edits, and Grok-checked revisions). This repo now supports both Wikipedia and Grokipedia URLs, optional side-by-side fetch of the matching live Grokipedia page when you start from Wikipedia, and a selectable Grok model list served from `GET /api/config`.

## Architecture Overview

1. The user submits a Wikipedia or Grokipedia URL through the frontend.
2. The backend validates the host and path (`/wiki/...` or `/page/...`).
3. Firecrawl scrapes the page to Markdown (Firecrawl v2 `onlyMainContent` API).
4. Optionally, for Wikipedia URLs, the backend scrapes the parallel `grokipedia.com/page/{slug}` article.
5. The backend sends the Markdown and a source-specific system prompt to OpenRouter, with optional streaming, structured outputs, web plugins, and tool calls.
6. The rewritten article (and metadata) returns to the frontend for rendering, insights, and comparison view.

## Features

- **Dual sources:** Wikipedia rewrite mode and Grokipedia refinement mode.
- **Live comparison:** Optional fetch of the matching grokipedia.com page when rewriting from Wikipedia.
- **Model selection:** Grok 4.3 (default), Grok 4.7, and Grok 4.20 via advanced settings.
- **Prompt transformation:** Truth-seeking, bias-aware rewriting aligned with Grokipedia’s editorial goals.
- **Usage telemetry:** Token counts, cost estimates, and cache savings when available.
- **Streaming responses:** Optional SSE proxy for OpenRouter streaming output.
- **Structured output mode:** JSON with flagged biases, added context, and confidence notes.
- **Web search augmentation:** OpenRouter `web` plugin or `:online` model variants.
- **Tool scaffold:** `lookup_section` function call for re-fetching article sections.
- **Frontend UX:** Diff view, insights sidebar, preference persistence, copy-to-clipboard, reading-time estimate, and table of contents.

## Prerequisites

- Node.js 18+
- [Firecrawl](https://firecrawl.dev) API key
- [OpenRouter](https://openrouter.ai) API key with access to xAI Grok models

## Environment Variables

Create `backend/.env` (see `backend/.env.example`):

```
FIRECRAWL_API_KEY=your_firecrawl_key
OPENROUTER_API_KEY=your_openrouter_key
MIDDLE_OUT_THRESHOLD=20000
RATE_LIMIT_WINDOW_MINUTES=1
RATE_LIMIT_MAX=30
```

## Installation

```bash
cd backend
npm install
```

The frontend is static HTML/JS/CSS — no build step.

## Running the Application

### Backend

```bash
cd backend
npm start
```

Express listens on port `3000` by default.

For local UI testing (serves `frontend/` on the same port as the API):

```bash
cd backend
node dev-server.js
```

- `POST /api/grokify` — Rewrite / refine endpoint
- `GET /api/config` — Default model and supported Grok model list
- `GET /health` — Health check

### Frontend

Serve `frontend/` behind the same origin as the API (for example `npx serve frontend` with a dev proxy to port 3000), or open `frontend/index.html` if CORS/proxy is configured.

## API Reference

### `POST /api/grokify`

```json
{
  "url": "https://en.wikipedia.org/wiki/Example",
  "stream": false,
  "settings": {
    "model": "x-ai/grok-4.3",
    "compareGrokipedia": true,
    "enablePromptCaching": false,
    "useMiddleOut": true,
    "structuredOutput": { "enabled": false },
    "webSearch": {
      "enabled": false,
      "maxResults": 3,
      "engine": "exa",
      "mode": "plugin"
    },
    "tooling": { "enabled": false },
    "temperature": 1.0,
    "top_p": 1.0,
    "max_tokens": 2048
  }
}
```

- `url` — Wikipedia (`*.wikipedia.org/wiki/...`) or Grokipedia (`grokipedia.com/page/...`).
- `settings.compareGrokipedia` — When `true` and the URL is Wikipedia, also scrape the matching Grokipedia page (response field `grokipediaLive`).

Non-streaming responses include `original`, `source` (`wikipedia` | `grokipedia`), `slug`, `grokipediaPageUrl`, and optional `grokipediaLive`.

## Testing

```bash
cd backend
npm test
```

## License

License not specified; add one before publishing if needed.