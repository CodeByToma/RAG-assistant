# RAG Assistant

[![CI](https://github.com/CodeByToma/RAG-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeByToma/RAG-assistant/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-brightgreen.svg)](package.json)

Chatbot public pour [codebytoma.fr](https://codebytoma.fr) — réponses à partir des pages du site, outils tracés avec **Sentry Agent Tracing**, widget en une ligne.

**[Démo en ligne](https://assistant.codebytoma.fr)** · **[Intégration widget](docs/INTEGRATION.md)** · **[Sécurité](docs/SECURITY.md)** · **[Traces Sentry](docs/SENTRY.md)** · [#sentrychallenge](https://dev.to/t/sentrychallenge)

<!-- Remplace par une capture / GIF de la démo
![Demo](docs/assets/demo.gif)
-->

```text
Visiteur  →  Hono API  →  Agent (tools)  →  LLM OpenAI-compatible (Groq…)
                ↓              ↓
           rate limit     BM25 (+ embeddings optionnels)
                ↓              ↓
            Sentry ←—— guardrails (prix, formulations)
```

## Stack

`Node 22+` · `Hono` · `Vercel AI SDK` · `BM25` maison · `@sentry/node` · Docker `256MB`

Pas de base vectorielle, pas de Next.js. ~15 fichiers Markdown → `data/index.json` en mémoire.

## Démarrage

```bash
cp .env.example .env
# mets LLM_API_KEY (ex. clé Groq : https://console.groq.com)
npm ci
npm run dev
```

→ http://localhost:3000

Sans clé API :

```bash
npm test
```

## Ce qu’il fait

- Cherche dans la doc publique (BM25 ; embeddings si `EMBEDDING_*` est renseigné)
- 3 outils : `search_knowledge`, `get_offer_details`, `get_contact_info`
- Garde-fous : pas de prix inventé, pas de « création offerte » sans le 49 € / 12 mois
- FR / EN selon le visiteur
- Widget Shadow DOM :  
  `<script src="https://assistant.codebytoma.fr/widget.js" defer></script>`
- Modes `optimized` / `unoptimized` pour comparer tokens & outils dans Sentry  
  (`npm run bench -- --mode both` → [`docs/bench-results.md`](docs/bench-results.md))

## Config

Le détail est dans [`.env.example`](.env.example). En pratique :

| | |
| --- | --- |
| `LLM_*` | API chat (défaut Groq + `qwen/qwen3.8-27b`) |
| `SENTRY_DSN` | vide = pas de Sentry |
| `EMBEDDING_*` | optionnel (sinon BM25 seul) |
| `RATE_LIMIT_*` | limite par visiteur + plafond global |

Le LLM n’est **pas** hébergé sur le petit VPS : seul ce service + l’index tournent dessus. Les messages partent chez le fournisseur d’IA (à dire sur la page confidentialité).

## Scripts utiles

```bash
npm test                 # offline
npm run ingest           # rebuild data/index.json
npm run ingest:check     # CI
npm run bench -- --mode both
npm run build
```

## Deploy

Image `ghcr.io/codebytoma/rag-assistant` · compose prod sur `127.0.0.1:3002` · workflow org sur `main`.

Fichiers : [`docker-compose.prod.yml`](docker-compose.prod.yml) · [`deploy/nginx/`](deploy/nginx/) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

## Licence

MIT — [CodeByToma](https://codebytoma.fr)
