import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { tokenize } from '../src/rag/bm25.js';
import { loadIndex, searchKnowledge, setIndexForTests, type SearchIndex } from '../src/rag/search.js';

describe('BM25 gold set', () => {
  beforeAll(() => {
    const index = JSON.parse(
      readFileSync(join(process.cwd(), 'data', 'index.json'), 'utf8'),
    ) as SearchIndex;
    setIndexForTests(index);
  });

  const cases: Array<{ q: string; expectSourceIncludes: string }> = [
    { q: 'Combien coûte un site vitrine', expectSourceIncludes: 'offre-site-vitrine' },
    { q: '49 euros par mois engagement', expectSourceIncludes: 'offre-site-vitrine' },
    { q: 'résiliation après 6 mois', expectSourceIncludes: 'resiliation' },
    { q: 'What happens if I stop after 6 months', expectSourceIncludes: 'resiliation' },
    { q: 'intégration IA devis', expectSourceIncludes: 'integration-ia' },
    { q: 'AI integration quote', expectSourceIncludes: 'integration-ia' },
    { q: 'audit gratuit 20 minutes', expectSourceIncludes: 'audit' },
    { q: 'free diagnostic 20 minutes', expectSourceIncludes: 'audit' },
    { q: 'contact email CodeByToma', expectSourceIncludes: 'contact' },
    { q: 'Île-de-France à distance', expectSourceIncludes: 'zone' },
    { q: 'protocols internet HTTP', expectSourceIncludes: 'protocols' },
    { q: 'RGPD confidentialité CNIL', expectSourceIncludes: 'rgpd' },
    { q: 'application sur mesure devis', expectSourceIncludes: 'application' },
    { q: 'custom web application dashboard', expectSourceIncludes: 'application' },
    { q: 'qui est Toma Chang ENSITECH', expectSourceIncludes: 'qui-est-toma' },
    { q: 'méthode audit proposition formation', expectSourceIncludes: 'methode' },
    { q: 'hébergement nom de domaine propriété', expectSourceIncludes: 'hebergement' },
    { q: 'formation équipe compétences techniques', expectSourceIncludes: 'formation' },
    { q: 'showcase website hosting domain', expectSourceIncludes: 'site-vitrine' },
    { q: 'FAQ arrêter le site préavis', expectSourceIncludes: 'faq' },
  ];

  it('tokenizes FR/EN without accents', () => {
    const tokens = tokenize('Création Offerte');
    expect(tokens.some((t) => t.startsWith('creat') || t === 'creation')).toBe(true);
    expect(tokenize('engagement').some((t) => t.startsWith('engag'))).toBe(true);
  });

  it('puts the right source in top 3 for ≥90% of gold questions', async () => {
    let hits = 0;
    for (const c of cases) {
      const res = await searchKnowledge(c.q, 3, { useEmbeddings: false });
      const ok = res.results.some((r) => r.source.includes(c.expectSourceIncludes));
      if (ok) hits += 1;
      else {
        console.warn(
          'miss',
          c.q,
          '→',
          res.results.map((r) => r.source),
        );
      }
    }
    const rate = hits / cases.length;
    expect(rate).toBeGreaterThanOrEqual(0.9);
  });

  it('returns no_relevant_source for nonsense', async () => {
    const res = await searchKnowledge('zzzzqxytplmn unrelated quantum banana firmware', 3, {
      useEmbeddings: false,
    });
    expect(res.note).toBe('no_relevant_source');
    expect(res.results).toHaveLength(0);
  });

  it('loads committed index', () => {
    setIndexForTests(null);
    const idx = loadIndex();
    expect(idx.chunks.length).toBeGreaterThan(10);
  });
});
