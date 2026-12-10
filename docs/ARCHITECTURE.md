# Architecture — RAG Assistant

Public-facing chat assistant for [CodeByToma](https://codebytoma.fr). Answers are grounded in committed Markdown under `knowledge/` and optional structured `offers.json`. No database at runtime.

## High-level flow

```mermaid
flowchart LR
  Client[Browser / widget] -->|HTTPS| Nginx[Nginx on VPS]
  Nginx -->|127.0.0.1:3002| Hono[Hono server]
  Hono --> Rate[Rate limiter]
  Rate --> Chat["/api/chat"]
  Chat --> Agent[AI SDK agent]
  Agent --> Tools[search_knowledge / get_offer_details]
  Tools --> Index[data/index.json]
  Agent --> LLM[OpenAI-compatible API]
  Hono --> Static[public/ demo + widget.js]
```

## Components

| Layer | Role |
| --- | --- |
| `public/` | Static demo page, embeddable `widget.js` (Shadow DOM, no build step). |
| `src/server.ts` | Hono app: CORS, body limits, `/api/health`, `/api/chat`, static files. |
| `src/agent/` | System prompt, tools, guardrails (price hallucination, regeneration). |
| `src/rag/` | Chunking, BM25 index build/load, optional embeddings when configured. |
| `src/security/` | Zod validation, visitor HMAC (no raw IP in logs), in-memory rate limits. |
| `data/index.json` | Pre-built search index (`npm run ingest`). |
| `src/instrument.ts` | Sentry init (must load before server via `node --import`). |

## Request path (`POST /api/chat`)

1. Parse JSON body (message, optional history, locale).
2. Derive `visitorId` = HMAC(client IP, `VISITOR_HASH_SECRET`) when `TRUST_PROXY=true` and `X-Forwarded-For` is present.
3. Rate-limit per visitor + global daily cap.
4. `runChat()` runs a bounded multi-step agent (`generateText` + tools).
5. Guardrails scan the final answer (allowed prices, offer questions).
6. JSON response: `answer`, `sources[]`, `conversationId`.

## Modes

- `RAG_MODE=optimized` (default): agent retrieves via tools (contest / production setting).
- `unoptimized`: baseline for benchmarks (different prompt path).

## Deployment shape

- **Image**: multi-stage `node:24-alpine`, non-root user, `dist/`, `public/`, `knowledge/`, `data/`.
- **VPS**: Docker Compose pulls GHCR image; port bound to `127.0.0.1:3002`; Nginx terminates TLS.
- **CI**: lint, typecheck, `ingest:check`, tests, build, Docker build (no push on PR branches).

## Related docs

- [INTEGRATION.md](./INTEGRATION.md) — embed the widget on `codebytoma.fr`.
- [SENTRY.md](./SENTRY.md) — tracing and sampling.
- [SOURCE_OF_TRUTH.md](./SOURCE_OF_TRUTH.md) — knowledge provenance.
- [PRIVACY-TODO.md](./PRIVACY-TODO.md) — RGPD / privacy page alignment.