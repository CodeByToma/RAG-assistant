# Privacy checklist — assistant ↔ codebytoma.fr/confidentialite

Align the **public assistant** with the main site privacy page. This is an internal checklist, not legal advice.

Public reference: [https://codebytoma.fr/confidentialite](https://codebytoma.fr/confidentialite)

## Data processed

| Data | Where | Notes |
| --- | --- | --- |
| Chat message text | LLM provider (Groq or other OpenAI-compatible API) | Transient processing; avoid personal data in UI copy. |
| Technical logs / traces | Sentry (if `SENTRY_DSN` set) | GenAI inputs/outputs enabled for demo — **public questions only**. |
| Visitor rate-limit key | In-memory HMAC(IP) | IP not stored raw when `VISITOR_HASH_SECRET` is set. |
| Conversation id | Response JSON + optional client storage | Opaque UUID; no account system. |

## UI / widget

- [x] FR/EN notice in widget and demo (“avoid personal data…”).
- [ ] Link to `/confidentialite` from widget footer if not already on parent page.
- [ ] Same wording as site policy on **subprocessors** (LLM + Sentry) once listed on `.fr`.

## Site policy updates (codebytoma.fr)

- [ ] Add **assistant.codebytoma.fr** as a distinct service if cookies/trackers differ from main site.
- [ ] Mention **chat content** sent to AI provider and optional **error/performance monitoring**.
- [ ] Retention: state that chat is not used to build marketing profiles (true for current design).
- [ ] Contact: `contact@codebytoma.fr` for rights requests.

## Technical hardening

- [x] `sendDefaultPii: false` in Sentry.
- [ ] Review Sentry data scrubbing rules in project settings (strip emails/phones if users ignore guidance).
- [ ] Revisit `dataCollection.genAI.inputs/outputs` before full production — may reduce to errors-only.
- [ ] Document DPA / SCCs with LLM vendor if required for your jurisdiction.

## Knowledge base

- [x] Only public marketing content in `knowledge/` (see SOURCE_OF_TRUTH).
- [ ] Re-run `npm run ingest` after any privacy-relevant page change on `.fr`.

## EN summary

The assistant processes chat messages through a third-party LLM and may record traces in Sentry. Users should not submit personal data. Update the main privacy policy to name the assistant subdomain, subprocessors, and retention. Tune Sentry GenAI capture before scaling traffic.