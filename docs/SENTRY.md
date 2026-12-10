# Sentry Agent Tracing — CodeByToma Assistant

Verified against [Sentry Node Agent Tracing](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/) and [Vercel AI integration](https://docs.sentry.io/platforms/javascript/guides/node/configuration/integrations/vercelai/) docs (December 2026). SDK: `@sentry/node` `^11.26.0`.

## What is instrumented

| Piece | How |
| --- | --- |
| `generateText` / tools / embeds | Automatic via `vercelAIIntegration` (default when tracing is on). Do **not** call AI SDK `registerTelemetry` — that would duplicate spans. |
| HTTP `/api/chat` | Sampled at 100%; conversation + user set before `runChat`. |
| Benchmark | Root span `bench.<mode>` with `forceTransaction: true`, `SENTRY_ENVIRONMENT=benchmark`. |
| RAG retrieve | Manual span `rag.retrieve` (`op: rag.retrieve`) with `rag.top_score`, `rag.n_chunks`. |
| Guardrails | Tag `guardrail` = `ok` \| `regenerated` \| `blocked`. |
| Errors | `Sentry.captureException` on provider / timeout failures (no secrets). |

Init file: `src/instrument.ts` (must load first):

```bash
node --import ./dist/instrument.js dist/server.js
```

Empty `SENTRY_DSN` → SDK disabled; the app still runs (tests / local without Sentry).

## Privacy / PII

- Prefer `dataCollection` (SDK v11). GenAI **inputs/outputs are on** for the contest (questions + answers visible in Conversations).
- Do **not** set visitor emails or raw IPs. `Sentry.setUser({ id })` uses an HMAC of the IP (`VISITOR_HASH_SECRET`).
- Demo + widget show a bilingual notice. Mirror the same wording on `codebytoma.fr/confidentialite` when the assistant goes live.

## Sampling (`tracesSampler`)

Head-based: if the root HTTP transaction is dropped, AI child spans are dropped too — so AI routes must be 100%.

| Condition | Rate |
| --- | --- |
| Attribute `gen_ai.operation.name` present | 1.0 |
| Name includes `/api/chat` or starts with `bench` | 1.0 |
| Name includes `/api/health` | 0 |
| Else | `inheritOrSampleWith(0.1)` |

## Conversations & tags

On every `/api/chat` request, **before** any model call:

```ts
Sentry.setConversationId(conversationId); // UUID from the widget (sessionStorage)
Sentry.setUser({ id: visitorId });        // HMAC, not the raw IP
```

Useful tags: `rag_mode`, `llm_model`, `locale`, `guardrail`.

Filter in Sentry: `gen_ai.conversation.id:<uuid>` or tag `rag_mode:unoptimized`.

## What you should see after a 3-turn chat

1. **Explore → Agents → Conversations** — one conversation with your `conversationId`, 3 user/assistant turns, tool calls nested.
2. **Explore → Agents → Traces** — waterfall with spans such as:
   - `gen_ai.invoke_agent` (or equivalent agent root — confirm exact names in your project)
   - model call (`gen_ai.generate_content` / `gen_ai.chat` — confirm in UI)
   - `gen_ai.execute_tool` for `search_knowledge` / `get_offer_details` / `get_contact_info`
   - optional `rag.retrieve`
3. **Explore → Agents → LLM Calls** — model id (`llama-3.3-70b-versatile`), latency, token counts.
4. **Dashboards → AI Agents** — Overview / Models / Tools.

**Groq / Llama cost in Sentry:** often missing (provider pricing not always mapped). Use `npm run bench` with `LLM_PRICE_IN_PER_MTOK` / `LLM_PRICE_OUT_PER_MTOK` and read [bench-results.md](./bench-results.md) instead of inventing a price.

## Before / after story

| Mode | Intentional issues | Fix in `optimized` |
| --- | --- | --- |
| `unoptimized` | Long system prompt, topK 8 full chunks, full history, uncapped `maxOutputTokens`; `get_offer_details` free-text + throws on unknown | Short prompt, topK≤3 truncated/deduped, history 6, max 400 tokens; zod enum + aliases + structured error; `isStepCount(4)` |
| `optimized` | Production defaults | — |

Run: `npm run bench -- --mode both` → updates `docs/bench-results.md` with tokens, steps, p50/p95, tool errors, guardrail rate, sample **trace IDs**.

## Finding a conversation

1. Note `conversationId` from the demo (Application → Session Storage → `cbt_assistant_conversation_id`) or from bench (`bench-<mode>-<scenario>`).
2. Sentry → Agents → Conversations → search that id.
3. Or Traces → filter `gen_ai.conversation.id`.
