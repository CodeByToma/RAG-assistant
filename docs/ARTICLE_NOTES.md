# Notes for the #sentrychallenge article

Outline for the English [dev.to](https://dev.to) write-up. Fill screenshots after a real bench run.

## Story arc

- **Problem**: Visitors ask about offers; answers must stay grounded (no invented pricing).
- **Approach**: Small Hono service + public Markdown knowledge + BM25 + tool-using agent + guardrails.
- **Ops**: One Docker container behind Nginx; GitHub Actions builds to GHCR and deploys over SSH (same pattern as [protocols](https://protocols.codebytoma.fr)).

## Talking points

1. **Source of truth** — Markdown in `knowledge/` maps to public URLs (`docs/SOURCE_OF_TRUTH.md`).
2. **RAG modes** — `optimized` (agent retrieves) vs `unoptimized` (baseline); bench with `npm run bench -- --mode both`.
3. **Guardrails** — Regex + regeneration when offer prices look wrong; only €49/mo vitrine from tools unless JSON says otherwise.
4. **Security** — Body size cap, CORS allowlist, HMAC visitor key (no IP logging), layered rate limits, Nginx `limit_req`.
5. **Observability** — Sentry Agent Tracing with deliberate sampling (`docs/SENTRY.md`).

## Live URLs (placeholders)

- Assistant: `https://assistant.codebytoma.fr`
- Widget: `https://assistant.codebytoma.fr/widget.js`
- Repo: `https://github.com/CodeByToma/RAG-assistant`

## Screenshots to capture

- Demo page with a pricing question and cited sources.
- Sentry trace showing gen_ai + tool spans.
- GitHub Actions deploy workflow green on `main`.

## What not to claim

- Not a substitute for legal advice on RGPD; site wording stays “pensé pour respecter le RGPD” per `knowledge/rgpd-confidentialite.md`.
- No guarantee of 24/7 availability on free-tier LLM APIs.