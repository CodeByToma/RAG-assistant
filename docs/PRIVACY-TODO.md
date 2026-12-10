# Privacy alignment checklist

Checklist to keep the public assistant aligned with [codebytoma.fr/confidentialite](https://codebytoma.fr/confidentialite). Not legal advice.

## Data processed

| Data | Where | Notes |
| --- | --- | --- |
| Chat message text | LLM provider (OpenAI-compatible API, e.g. Groq) | Ask visitors not to enter personal data |
| Traces (optional) | Sentry when `SENTRY_DSN` is set | GenAI inputs/outputs may be recorded for Agent Tracing demos |
| Rate-limit key | In-memory HMAC of the IP | Raw IP is not sent to Sentry |
| Conversation id | Client + API response | Opaque UUID, no accounts |

## Already in this repo

- [x] Bilingual privacy notice on the demo page and widget
- [x] Knowledge limited to public marketing content (`docs/SOURCE_OF_TRUTH.md`)
- [x] Sentry configured without shipping raw IPs (`setUser` uses a hash)

## Update on codebytoma.fr `/confidentialite`

- [ ] Mention `assistant.codebytoma.fr`
- [ ] Name the AI provider and Sentry as processors / tools used by the assistant
- [ ] Retention / purpose: chat is not used for marketing profiles
- [ ] Rights contact remains `contact@codebytoma.fr`

## Before scaling traffic

- [ ] Review Sentry scrubbing (emails / phone numbers)
- [ ] Decide whether GenAI input/output capture stays on outside contest demos
- [ ] Re-run `npm run ingest` after privacy-related copy changes on the main site
