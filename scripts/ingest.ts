/**
 * Build data/index.json from knowledge/*.md — BM25 stats (+ optional embeddings).
 * `npm run ingest:check` fails if the committed index hash does not match knowledge/.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chunkDocument, parseFrontMatter, type KnowledgeChunk } from '../src/rag/chunk.js';
import { statsFromChunks, type SearchIndex } from '../src/rag/search.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const knowledgeDir = join(root, 'knowledge');
const indexPath = join(root, 'data', 'index.json');

const SOURCE_URLS: Record<string, string> = {
  'qui-est-toma.md': 'https://codebytoma.fr',
  'methode-de-travail.md': 'https://codebytoma.fr',
  'audit-gratuit.md': 'https://codebytoma.fr',
  'offre-site-vitrine.md': 'https://codebytoma.fr/offres',
  'offre-integration-ia.md': 'https://codebytoma.fr/offres',
  'offre-application-sur-mesure.md': 'https://codebytoma.fr/offres',
  'hebergement-propriete.md': 'https://codebytoma.fr/cgv',
  'formation-suivi.md': 'https://codebytoma.fr',
  'rgpd-confidentialite.md': 'https://codebytoma.fr/confidentialite',
  'resiliation-engagement.md': 'https://codebytoma.fr/cgv',
  'zone-intervention.md': 'https://codebytoma.fr',
  'contact.md': 'https://codebytoma.fr',
  'projet-protocols.md': 'https://protocols.codebytoma.fr',
  'faq.md': 'https://codebytoma.fr',
  'portfolio-parcours.md': 'https://codebytoma.fr/portfolio',
};

function knowledgeHash(): string {
  const files = readdirSync(knowledgeDir)
    .filter((f) => f.endsWith('.md') || f === 'offers.json')
    .sort();
  const h = createHash('sha256');
  for (const f of files) {
    h.update(f);
    h.update('\0');
    h.update(readFileSync(join(knowledgeDir, f)));
    h.update('\0');
  }
  return h.digest('hex');
}

export function buildIndex(): SearchIndex {
  const hash = knowledgeHash();
  const mdFiles = readdirSync(knowledgeDir).filter((f) => f.endsWith('.md')).sort();
  const chunks: KnowledgeChunk[] = [];

  for (const file of mdFiles) {
    const raw = readFileSync(join(knowledgeDir, file), 'utf8');
    const { keywordsEn, sourceUrl, body } = parseFrontMatter(raw);
    const url = sourceUrl || SOURCE_URLS[file] || 'https://codebytoma.fr';
    chunks.push(
      ...chunkDocument({
        source: file.replace(/\.md$/, ''),
        url,
        keywordsEn,
        body,
      }),
    );
  }

  const bm25 = statsFromChunks(chunks);
  return {
    version: 1,
    knowledgeHash: hash,
    createdAt: new Date().toISOString(),
    chunks,
    bm25,
    embeddings: null,
  };
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const built = buildIndex();

  if (checkOnly) {
    let existing: SearchIndex;
    try {
      existing = JSON.parse(readFileSync(indexPath, 'utf8')) as SearchIndex;
    } catch {
      console.error('ingest:check failed — data/index.json missing');
      process.exit(1);
    }
    if (existing.knowledgeHash !== built.knowledgeHash) {
      console.error(
        `ingest:check failed — index stale (index=${existing.knowledgeHash.slice(0, 12)}… knowledge=${built.knowledgeHash.slice(0, 12)}…)`,
      );
      process.exit(1);
    }
    if (existing.chunks.length !== built.chunks.length) {
      console.error('ingest:check failed — chunk count mismatch; re-run npm run ingest');
      process.exit(1);
    }
    console.log(`ingest:check OK (${existing.chunks.length} chunks, hash ${existing.knowledgeHash.slice(0, 12)}…)`);
    return;
  }

  mkdirSync(dirname(indexPath), { recursive: true });
  writeFileSync(indexPath, `${JSON.stringify(built, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${indexPath} (${built.chunks.length} chunks, hash ${built.knowledgeHash.slice(0, 12)}…)`);
}

main();
