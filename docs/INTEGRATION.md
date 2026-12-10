# Integration — embed the assistant

## Production widget (recommended)

Add one line before `</body>` on pages that should show the chat bubble (e.g. `codebytoma.fr`):

```html
<script src="https://assistant.codebytoma.fr/widget.js" defer></script>
```

### Attributes

| Attribute | Values | Default |
| --- | --- | --- |
| `data-lang` | `fr`, `en` | From `navigator.language` |
| `data-position` | `br`, `bl` | `br` (bottom-right) |

Example:

```html
<script
  src="https://assistant.codebytoma.fr/widget.js"
  defer
  data-lang="fr"
  data-position="br"
></script>
```

The script derives the API origin from its own URL, opens a Shadow DOM UI, and `POST`s to `/api/chat` with CORS credentials disabled.

## CORS

The server allows origins listed in `ALLOWED_ORIGINS` (see `.env.example`). Add each site that embeds the widget, e.g.:

```
ALLOWED_ORIGINS=https://codebytoma.fr,https://www.codebytoma.fr,https://assistant.codebytoma.fr
```

## Demo page

`https://assistant.codebytoma.fr/` serves the full-page demo (`public/index.html` + `demo.js`). Use it for QA and Sentry trace links.

## Local development

1. Copy `.env.example` → `.env` and set `LLM_API_KEY`, `VISITOR_HASH_SECRET`.
2. `npm run ingest` then `npm run dev`.
3. Open `http://localhost:3000` or load `http://localhost:3000/widget.js` from a test HTML file (add `http://localhost:3000` to `ALLOWED_ORIGINS` if needed).

## Docker

```bash
docker compose up --build
```

Same port `3000`; use the compose file’s `.env` for keys.

## Rate limits (defense in depth)

- **Application**: burst (10s) + `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_DAY`, `GLOBAL_DAILY_REQUEST_CAP`, plus 1 in-flight `/api/chat` per visitor.
- **Nginx** (production): `limit_req` on `/api/chat` (~30 req/min/IP) — see `deploy/nginx/assistant.codebytoma.fr.conf`.

Full threat model and OWASP mapping: [`SECURITY.md`](SECURITY.md).

## Privacy copy

Show a short notice near the widget (the bundled UI already does in FR/EN). Link to [https://codebytoma.fr/confidentialite](https://codebytoma.fr/confidentialite).