/**
 * In-memory retrieval: BM25 by default; optional RRF fusion with embeddings.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Sentry from '@sentry/node';
import { bm25Rank, buildBm25Stats, type Bm25Stats } from './bm25.js';
import { cosineSimilarity, embedQuery } from './embeddings.js';
import type { KnowledgeChunk } from './chunk.js';

export type SearchHit = {
  id: string;
  source: string;
  url: string;
  title: string;
  text: string;
  score: number;
};

export type SearchIndex = {
  version: 1;
  knowledgeHash: string;
  createdAt: string;
  chunks: KnowledgeChunk[];
  bm25: Bm25Stats;
  embeddings?: number[][] | null;
};

export type SearchResult = {
  results: SearchHit[];
  note?: 'no_relevant_source';
};

const RELEVANCE_THRESHOLD = 0.8;

let loaded: SearchIndex | null = null;

function defaultIndexPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // dist/rag -> ../../data ; src/rag (tsx) -> ../../data
  return join(here, '..', '..', 'data', 'index.json');
}

export function loadIndex(path = defaultIndexPath()): SearchIndex {
  const raw = readFileSync(path, 'utf8');
  const parsed = JSON.parse(raw) as SearchIndex;
  loaded = parsed;
  return parsed;
}

export function getIndex(): SearchIndex {
  if (!loaded) return loadIndex();
  return loaded;
}

export function setIndexForTests(index: SearchIndex | null): void {
  loaded = index;
}

function rrfFuse(
  lists: Array<Array<{ index: number; score: number }>>,
  k = 60,
): Array<{ index: number; score: number }> {
  const scores = new Map<number, number>();
  for (const list of lists) {
    list.forEach((item, rank) => {
      const add = 1 / (k + rank + 1);
      scores.set(item.index, (scores.get(item.index) ?? 0) + add);
    });
  }
  return [...scores.entries()]
    .map(([index, score]) => ({ index, score }))
    .sort((a, b) => b.score - a.score);
}

export async function searchKnowledge(
  query: string,
  topK: number,
  options?: { truncateWords?: number; useEmbeddings?: boolean },
): Promise<SearchResult> {
  return Sentry.startSpan(
    {
      name: 'rag.retrieve',
      op: 'rag.retrieve',
      attributes: {
        'rag.top_k': topK,
      },
    },
    async (span) => {
      const index = getIndex();
      const k = Math.max(1, Math.min(topK, 8));
      const bm25Hits = bm25Rank(query, index.bm25, Math.max(k * 3, 10));

      let ranked = bm25Hits;
      if (options?.useEmbeddings !== false && index.embeddings?.length) {
        const qEmb = await embedQuery(query);
        if (qEmb) {
          const vecHits = index.embeddings
            .map((emb, i) => ({ index: i, score: cosineSimilarity(qEmb, emb) }))
            .filter((h) => h.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, Math.max(k * 3, 10));
          ranked = rrfFuse([bm25Hits, vecHits]);
        }
      }

      const top = ranked.slice(0, k);
      const best = top[0]?.score ?? 0;
      span.setAttribute('rag.top_score', best);
      span.setAttribute('rag.n_chunks', top.length);

      if (top.length === 0 || best < RELEVANCE_THRESHOLD) {
        return { results: [], note: 'no_relevant_source' as const };
      }

      const truncate = options?.truncateWords ?? 250;
      const seen = new Set<string>();
      const results: SearchHit[] = [];

      for (const hit of top) {
        const chunk = index.chunks[hit.index];
        if (!chunk) continue;
        const dedupeKey = `${chunk.source}::${chunk.title}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        results.push({
          id: chunk.id,
          source: chunk.source,
          url: chunk.url,
          title: chunk.title,
          text: truncateWords(chunk.text, truncate),
          score: hit.score,
        });
      }

      if (results.length === 0) {
        return { results: [], note: 'no_relevant_source' as const };
      }
      return { results };
    },
  );
}

function truncateWords(text: string, maxWords: number): string {
  const words = text.split(/\s+/);
  if (words.length <= maxWords) return text;
  return `${words.slice(0, maxWords).join(' ')}…`;
}

/** Rebuild BM25 stats from chunk texts (used by ingest). */
export function statsFromChunks(chunks: KnowledgeChunk[]): Bm25Stats {
  const docs = chunks.map(
    (c) => `${c.source.replace(/-/g, ' ')}\n${c.title}\n${c.keywordsEn.join(' ')}\n${c.text}`,
  );
  return buildBm25Stats(docs);
}
