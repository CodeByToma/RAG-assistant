# CodeByToma RAG Assistant

[![CI](https://github.com/CodeByToma/RAG-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeByToma/RAG-assistant/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<!-- DEMO_SCREENSHOT: replace with a GIF or screenshot of the demo page -->
> **Placeholder image** — drop a demo GIF/screenshot here before publishing.

Public RAG assistant for [CodeByToma](https://codebytoma.fr): answers from public knowledge only, with **Sentry Agent Tracing**, bilingual FR/EN UI, and an embeddable widget.

- **Live demo:** https://assistant.codebytoma.fr  
- **Challenge:** [Sentry Agent Tracing Challenge](https://dev.to/challenges) (`#sentrychallenge`)

## What it is

A small Node.js service (Hono + Vercel AI SDK) that:

1. Retrieves short Markdown excerpts with **BM25** (optional embeddings)
2. Calls three **read-only tools** (`search_knowledge`, `get_offer_details`, `get_contact_info`)
3. Applies **output guardrails** (no invented prices, careful GDPR wording)
4. Emits **Sentry Agent Tracing** spans for model calls, tools, tokens, and conversations

Built for TPE/PME visitors on the website, and for a technical English-speaking audience on GitHub / dev.to.

## Architecture

```mermaid
flowchart LR
  Visitor -->|widget / demo| Hono
  Hono -->|rate limit + validate| Agent
  Agent -->|generateText + tools| LLM["OpenAI-compatible LLM (Groq by default)"]
  Agent --> Tools
  Tools --> BM25["In-memory BM25 index"]
  Agent --> Guardrails
  Agent --> Sentry["Sentry Agent Tracing"]
  Hono --> Sentry
```

## Features

- Bilingual demo page + one-line embeddable widget (Shadow DOM)
- Lightweight RAG: BM25 by default; optional vector fusion when `EMBEDDING_*` is set
- Three tools with structured errors (no crash loops in optimized mode)
- Guardrails: price inventing, incomplete “free” claims, “GDPR compliant” wording
- Per-visitor + global rate limits; CORS allow-list; hashed visitor IDs
- `RAG_MODE=unoptimized|optimized` for a real before/after Sentry story (see `docs/bench-results.md`)

## Quick start

```bash
cp .env.example .env
npm ci
npm test          # no API key required
npm run ingest:check
```

With a Groq (or other OpenAI-compatible) key in `.env`:

```bash
npm run dev
# open http://localhost:3000
```

## Configuration

See [`.env.example`](.env.example). In production the process refuses to start without `LLM_API_KEY`, `VISITOR_HASH_SECRET`, and `ALLOWED_ORIGINS`.

| Variable | Role |
| --- | --- |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | Any OpenAI-compatible chat API (default Groq + `llama-3.3-70b-versatile`) |
| `EMBEDDING_*` | Optional; leave empty for BM25-only (Groq has no embeddings API) |
| `RAG_MODE` | `optimized` (default) or `unoptimized` (benchmark only — never from visitor requests) |
| `SENTRY_DSN` | Empty = Sentry disabled; app still runs |
| `RATE_LIMIT_*` / `GLOBAL_DAILY_REQUEST_CAP` | Protect the free API tier |

## Choosing an LLM

Point `LLM_BASE_URL` at Groq, OpenRouter, OpenAI, or any compatible gateway.

**Honest note:** the LLM is not hosted on the same small VPS as the website. A local model would be slow, weak at French + tool calling, and would compete for RAM/CPU with other services. This app is only the HTTP API + in-memory index; chat text goes to the configured AI provider. Knowledge is public — say so on the privacy page (`docs/PRIVACY-TODO.md`). Do not describe this chatbot as running on a “private server.”

## Sentry Agent Tracing

Instrumented with `@sentry/node` ≥ 11.26 (`vercelAIIntegration` is default when tracing is on):

- Model calls, tool executions, token usage, latency
- `Sentry.setConversationId` + hashed `setUser` for the Conversations view
- 100% sampling on `/api/chat` and `bench.*`; health checks unsampled
- Tags: `rag_mode`, `llm_model`, `locale`, `guardrail`

Details and how to read a trace: [`docs/SENTRY.md`](docs/SENTRY.md).  
Before/after numbers: [`docs/bench-results.md`](docs/bench-results.md) (filled by `npm run bench -- --mode both`).  
Article outline + screenshot checklist: [`docs/ARTICLE_NOTES.md`](docs/ARTICLE_NOTES.md).

## Testing

```bash
npm run lint
npm run typecheck
npm test
npm run ingest:check
npm run build
```

Tests never call a real LLM. Live checks (optional):

```bash
npm run eval
npm run bench -- --mode both
```

## Deploying

- Image: `ghcr.io/codebytoma/rag-assistant:latest`
- Compose: [`docker-compose.prod.yml`](docker-compose.prod.yml) (binds `127.0.0.1:3002` only)
- CI deploy: [`CodeByToma/.github` reusable workflow](https://github.com/CodeByToma/.github) on push to `main`
- Nginx sample: [`deploy/nginx/assistant.codebytoma.fr.conf`](deploy/nginx/assistant.codebytoma.fr.conf)
- Widget: [`docs/INTEGRATION.md`](docs/INTEGRATION.md)

One-time VPS bootstrap (DNS, `.env`, sudoers, Certbot) stays in a **local** `DEPLOIEMENT.md` (gitignored).

## Security & privacy

- No secrets in git (`.env`, `.cursor/` ignored)
- Tools are read-only; no arbitrary URLs or code execution
- Visitor IPs are HMAC-hashed before Sentry
- Demo/widget privacy notice is bilingual; site privacy page updates are listed in `docs/PRIVACY-TODO.md`

## Roadmap

- Streaming responses (after guardrails strategy for partial text)
- Optional embeddings by default when a free embedding endpoint is available
- Widget theming options for host sites

## License

MIT © CodeByToma
