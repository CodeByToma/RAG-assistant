# Security

Hardening for a **public chatbot API** (no accounts). Mitigations map to [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/) and classic web controls.

## Threat model (short)

| Threat | Mitigation |
| --- | --- |
| Prompt injection / jailbreak (LLM01) | Constrained system prompt; injection heuristics + reminder; RAG excerpts marked untrusted; read-only tools; output guardrails |
| Sensitive disclosure (LLM02) | No secrets in prompts; visitor id = HMAC(IP), never raw IP in Sentry; production errors are generic |
| Supply-chain / tool abuse (LLM06) | Tools are code-defined, least privilege (search / offers / contact only); booking URL host allowlist |
| Improper output / XSS (LLM05) | Sanitize assistant text + source URLs; demo UI uses `textContent` / DOM links; CSP on demo pages |
| Unbounded consumption (LLM10) | Body ≤ 8 KB; message/history caps; burst + per-minute + per-day + global caps; 1 in-flight request / visitor; Nginx `limit_req` |
| CSRF / abuse | CORS allowlist; production requires `Origin`; no cookies/credentials on `/api/chat` |
| SSRF / open redirect | Source URLs and booking links restricted to `*.codebytoma.fr` |

Heuristic injection detection is **not** a security boundary — it only raises friction and Sentry tags.

## Request path

1. Security headers (`X-Content-Type-Options`, `frame-ancestors`/`X-Frame-Options`, HSTS in production, CORP/COOP, …).
2. CORS: reflect only `ALLOWED_ORIGINS`.
3. `Content-Type: application/json` required; body size limit.
4. Zod validation + Unicode normalize / strip zero-width / reject control chars.
5. Rate limits + in-flight guard (hashed visitor id).
6. Agent run → sanitize answer/sources → JSON (`Cache-Control: no-store`).

## Config (production)

Required: `LLM_API_KEY`, `VISITOR_HASH_SECRET` (≥16 chars), `ALLOWED_ORIGINS`.

Recommended: `TRUST_PROXY=true` **only** behind Nginx that sets `X-Real-IP` / `X-Forwarded-For` (see `deploy/nginx/`).

Never commit `.env`. Rotate `VISITOR_HASH_SECRET` if leaked (visitor ids change; rate-limit buckets reset).

## What we deliberately do not do

- No user accounts / JWT (widget is anonymous).
- No storing chat transcripts on the VPS (LLM provider still receives prompts — disclose on the privacy page).
- No “AI firewall” product — keep the surface small and observable via Sentry tags (`prompt_injection_suspected`, `guardrail`, `rag_mode`).
