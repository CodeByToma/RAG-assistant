/**
 * Hand-rolled BM25 with light FR/EN normalization — no heavy NLP deps.
 */

const FR_STOP = new Set(
  `le la les un une des de du au aux et ou mais donc or ni car je tu il elle on nous vous ils elles mon ma mes ton ta tes son sa ses ce cet cette ces qui que quoi dont où ne pas plus moins très trop aussi bien comme avec sans pour par sur sous dans entre chez vers dès quant quoi dont lequel laquelle lesquels lesquelles y en ce`.split(
    /\s+/,
  ),
);

const EN_STOP = new Set(
  `the a an and or but if in on at to for of as by with from into over after before about between through during without within along across behind beyond under above than then so such that this these those is are was were be been being have has had do does did will would can could should may might must i you he she it we they me him her us them my your his its our their what which who whom whose where when why how not no nor only own same so than too very just also`.split(
    /\s+/,
  ),
);

const SUFFIXES = [
  'issements',
  'issement',
  'ations',
  'ation',
  'ements',
  'ement',
  'ments',
  'ment',
  'tions',
  'tion',
  'ances',
  'ance',
  'ences',
  'ence',
  'iques',
  'ique',
  'ables',
  'able',
  'ives',
  'ive',
  'eurs',
  'eur',
  'euses',
  'euse',
  'ings',
  'ing',
  'edly',
  'edly',
  'ness',
  'ment',
  'ally',
  'ially',
  'ies',
  'ied',
  'ing',
  'ers',
  'er',
  'est',
  'ly',
  'ed',
  'es',
  's',
];

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function lightStem(token: string): string {
  if (token.length < 6) return token;
  for (const suf of SUFFIXES) {
    // Keep stems long enough to stay discriminative (creation → creat, not crea).
    if (token.endsWith(suf) && token.length - suf.length >= 5) {
      return token.slice(0, -suf.length);
    }
  }
  return token;
}

export function tokenize(input: string): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  return norm
    .split(' ')
    .filter((t) => t.length > 1 && !FR_STOP.has(t) && !EN_STOP.has(t))
    .map(lightStem);
}

export type Bm25Stats = {
  N: number;
  avgdl: number;
  docLens: number[];
  /** term -> document frequency */
  df: Record<string, number>;
  /** per-doc term frequencies */
  tfs: Array<Record<string, number>>;
};

export function buildBm25Stats(docs: string[]): Bm25Stats {
  const tfs: Array<Record<string, number>> = [];
  const df: Record<string, number> = {};
  const docLens: number[] = [];

  for (const doc of docs) {
    const tokens = tokenize(doc);
    docLens.push(tokens.length);
    const tf: Record<string, number> = {};
    const seen = new Set<string>();
    for (const t of tokens) {
      tf[t] = (tf[t] ?? 0) + 1;
      if (!seen.has(t)) {
        df[t] = (df[t] ?? 0) + 1;
        seen.add(t);
      }
    }
    tfs.push(tf);
  }

  const N = docs.length;
  const avgdl = N === 0 ? 0 : docLens.reduce((a, b) => a + b, 0) / N;
  return { N, avgdl, docLens, df, tfs };
}

export function bm25Score(
  queryTokens: string[],
  docIndex: number,
  stats: Bm25Stats,
  k1 = 1.2,
  b = 0.75,
): number {
  const tf = stats.tfs[docIndex] ?? {};
  const dl = stats.docLens[docIndex] ?? 0;
  let score = 0;
  for (const term of queryTokens) {
    const f = tf[term] ?? 0;
    if (f === 0) continue;
    const n_qi = stats.df[term] ?? 0;
    const idf = Math.log(1 + (stats.N - n_qi + 0.5) / (n_qi + 0.5));
    const denom = f + k1 * (1 - b + b * (dl / (stats.avgdl || 1)));
    score += idf * ((f * (k1 + 1)) / denom);
  }
  return score;
}

export function bm25Rank(
  query: string,
  stats: Bm25Stats,
  topK: number,
): Array<{ index: number; score: number }> {
  const q = tokenize(query);
  if (q.length === 0 || stats.N === 0) return [];
  const scores: Array<{ index: number; score: number }> = [];
  for (let i = 0; i < stats.N; i++) {
    const score = bm25Score(q, i, stats);
    if (score > 0) scores.push({ index: i, score });
  }
  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, topK);
}
