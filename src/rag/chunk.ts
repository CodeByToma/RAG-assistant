/**
 * Split knowledge Markdown into retrieval chunks (~150–300 words) keyed by ## headings.
 */

export type KnowledgeChunk = {
  id: string;
  source: string;
  url: string;
  title: string;
  text: string;
  keywordsEn: string[];
};

export type ParsedDoc = {
  source: string;
  url: string;
  keywordsEn: string[];
  body: string;
};

const FRONT_MATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

export function parseFrontMatter(raw: string): {
  keywordsEn: string[];
  sourceUrl: string;
  body: string;
} {
  const match = FRONT_MATTER_RE.exec(raw);
  if (!match) {
    return { keywordsEn: [], sourceUrl: '', body: raw.trim() };
  }
  const fm = match[1] ?? '';
  const body = raw.slice(match[0].length).trim();
  const keywordsLine = fm
    .split(/\r?\n/)
    .find((l) => l.startsWith('keywords_en:'));
  const urlLine = fm.split(/\r?\n/).find((l) => l.startsWith('source_url:'));
  const keywordsEn = (keywordsLine ?? '')
    .replace(/^keywords_en:\s*/, '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const sourceUrl = (urlLine ?? '').replace(/^source_url:\s*/, '').trim();
  return { keywordsEn, sourceUrl, body };
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

/**
 * Chunk a document by ## sections. Oversized sections are split on paragraphs
 * while keeping the section title and document name in context.
 */
export function chunkDocument(doc: ParsedDoc): KnowledgeChunk[] {
  const sections = splitByH2(doc.body);
  const chunks: KnowledgeChunk[] = [];
  let idx = 0;

  for (const section of sections) {
    const title = section.title || doc.source;
    const pieces = splitToWordBudget(section.content, 150, 300);
    for (const piece of pieces) {
      const text = [`Document: ${doc.source}`, `Section: ${title}`, '', piece]
        .join('\n')
        .trim();
      chunks.push({
        id: `${slugify(doc.source)}-${idx++}`,
        source: doc.source,
        url: doc.url,
        title,
        text,
        keywordsEn: doc.keywordsEn,
      });
    }
  }

  return chunks;
}

function splitByH2(body: string): Array<{ title: string; content: string }> {
  const lines = body.split(/\r?\n/);
  const sections: Array<{ title: string; content: string }> = [];
  let currentTitle = '';
  let buf: string[] = [];

  const flush = () => {
    const content = buf.join('\n').trim();
    if (content || currentTitle) {
      sections.push({ title: currentTitle, content });
    }
    buf = [];
  };

  for (const line of lines) {
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      flush();
      currentTitle = (h2[1] ?? '').trim();
      continue;
    }
    // Skip top-level # title from body content (kept via document name)
    if (/^#\s+/.test(line) && buf.length === 0 && !currentTitle) {
      continue;
    }
    buf.push(line);
  }
  flush();

  if (sections.length === 0) {
    return [{ title: '', content: body.trim() }];
  }
  return sections;
}

function splitToWordBudget(
  content: string,
  minWords: number,
  maxWords: number,
): string[] {
  const trimmed = content.trim();
  if (!trimmed) return [];
  if (wordCount(trimmed) <= maxWords) return [trimmed];

  const paragraphs = trimmed.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let current = '';

  for (const p of paragraphs) {
    const candidate = current ? `${current}\n\n${p}` : p;
    if (wordCount(candidate) > maxWords && current) {
      if (wordCount(current) >= minWords || out.length === 0) {
        out.push(current);
        current = p;
      } else {
        // merge short leftover into previous if possible
        const last = out.pop();
        if (last && wordCount(`${last}\n\n${current}`) <= maxWords + 50) {
          out.push(`${last}\n\n${current}`);
        } else if (last) {
          out.push(last, current);
        } else {
          out.push(current);
        }
        current = p;
      }
    } else {
      current = candidate;
    }
  }
  if (current) out.push(current);
  return out;
}
