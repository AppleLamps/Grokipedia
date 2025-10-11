## Objective

Identify incremental enhancements for Grokipedia’s OpenRouter integration that improve reliability, observability, and factual rigor while keeping the current architecture (Express backend + vanilla JS frontend).

## Prerequisites

1. Ensure backend `.env` contains valid `FIRECRAWL_API_KEY` and `OPENROUTER_API_KEY`.
2. Install any needed npm packages for streaming proxies (e.g., `eventsource-parser`) during implementation.
3. Verify access to OpenRouter account Activity dashboard for cross-checking usage/caching data.

## Phase 1 – Telemetry & Response Handling

### Step 1.1 – Capture Usage Metrics
- Backend: modify `rewriteArticle` to accept an options object and include `usage: { include: true }` in the request body.
- Parse the `usage` block (prompt, completion, cached tokens, cost) from the OpenRouter response.
- Propagate metrics to the Express route response, e.g., `{ content, usage }`.
- Frontend: adjust `main.js` to display token counts and cache savings beneath the rewritten article.

### Step 1.2 – Add Streaming Support
- Backend: when `stream` query param is truthy, forward request to OpenRouter with `stream: true`.
- Use `eventsource-parser` (or Node native streams) to relay SSE chunks to the browser; handle heartbeat comments.
- Frontend: add incremental rendering (append to `<div id="result">`) while streaming; show spinner until `finish_reason` received.
- Include graceful cancellation via `AbortController` to stop long runs.

## Phase 2 – Prompt Efficiency & Controls

### Step 2.1 – Prompt Caching Readiness
- Expose a backend flag (`enablePromptCaching`) that injects `cache_control` around the static system prompt when the target model requires manual caching (e.g., Anthropic, Gemini).
- Store a hash of the prompt+model to log cache hit attempts; optionally surface `usage.cache_discount` returned by OpenRouter.
- Create admin endpoint or CLI script to inspect cache perf using `/api/v1/generation` and Activity dashboard.

### Step 2.2 – Message Transforms for Long Articles
- Allow clients to request middle-out compression via `transforms: ["middle-out"]` when markdown length exceeds a chosen threshold (configurable environment variable).
- Document fallback strategy (return 413 vs. auto-transform) in route comments.

### Step 2.3 – Sampling Parameters Dashboard
- Update backend to accept optional fields (`temperature`, `top_p`, `max_tokens`) and forward them to OpenRouter when provided.
- Frontend: add advanced settings accordion where power users can adjust these values before hitting “Grokify”.

## Phase 3 – Context Expansion & Verification

### Step 3.1 – Web Search Augmentation (Optional)
- Add server-side support for `web` plugin payloads (`plugins: [{ id: "web", max_results }])` or `:online` model suffix.
- Provide frontend toggle “Augment with live web search” and allow customizing `max_results` and `engine` (`native` vs `exa`).
- Pipe search citations (returned in annotations) into the final UI for verification.

### Step 3.2 – Structured Output Mode
- Define JSON schema capturing: `rewritten_markdown`, `flagged_biases`, `missing_context`, `confidence_notes`.
- If schema mode is enabled, set `response_format: { type: "json_schema", json_schema: { ... } }` and parse the structured result before rendering markdown.
- Update UI to render markdown plus a sidebar summarizing flagged items.

### Step 3.3 – Tool Hook Scaffold
- Outline a `lookup_section` tool spec that accepts `heading` or `section_index` and returns the corresponding original markdown snippet.
- Add backend stub that, when invoked, re-calls Firecrawl (or cached copy) to fetch the requested section.
- Keep an agent loop in the backend (model response check → tool execution → follow-up request) ready for future activation once tool-capable models are used.

## Phase 4 – Quality Assurance & Monitoring

### Step 4.1 – Automated Tests
- Backend: add integration tests (e.g., using `supertest` + mocked fetch) covering success, invalid URL, streaming path, structured output path.
- Frontend: create smoke tests with a headless browser or component tests (e.g., Playwright) to verify streaming UI and metrics rendering.

### Step 4.2 – Observability
- Implement request/response logging (redacting markdown content) with timing metrics and response sizes.
- Add basic rate-limit guardrails to prevent abusive traffic (per IP throttling).
- Set up alerting (e.g., using health check uptime monitors) for the `/health` endpoint.

### Step 4.3 – Manual Validation Checklist
- Confirm that usage figures align with OpenRouter Activity page for multiple runs.
- Verify streaming cancellation stops billing by monitoring OpenRouter logs.
- Test prompt caching flag with supported model to ensure cache hits recorded.
- Run long-article scenario to validate middle-out compression prevents 413 errors.

## Deliverables Summary
- API enhancements supporting usage metrics, streaming, configurable prompts, caching, structured output, and optional web augmentation.
- Frontend updates exposing advanced controls, telemetry display, and progressive rendering.
- Testing + monitoring plan ensuring reliability as features expand.
