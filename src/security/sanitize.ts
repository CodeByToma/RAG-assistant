/**
 * Input/output sanitization — OWASP LLM05 Improper Output Handling + XSS basics.
 */

const ZERO_WIDTH =
  /[\u200B-\u200D\u2060\uFEFF\u00AD\u180E\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

const HTML_TAG = /<\/?[a-zA-Z][^>]*>/g;
const DANGEROUS_PROTO = /^(javascript|data|vbscript|file):/i;

/** Strip invisible / bidi-control chars often used in prompt injection. */
export function stripInvisible(input: string): string {
  return input.replace(ZERO_WIDTH, '');
}

/** Normalize user text before LLM + validation. */
export function normalizeUserText(input: string): string {
  return stripInvisible(input).normalize('NFC').trim();
}

/**
 * Sanitize model output for safe JSON → browser textContent.
 * Strips HTML-looking tags and null bytes; does not interpret Markdown as HTML.
 */
export function sanitizeAssistantText(input: string): string {
  return stripInvisible(input)
    .split('\0')
    .join('')
    .replace(HTML_TAG, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** Only allow http(s) URLs on CodeByToma hosts (or relative paths rejected). */
export function sanitizeSourceUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (DANGEROUS_PROTO.test(url.trim())) return null;

  const host = parsed.hostname.toLowerCase();
  const allowed =
    host === 'codebytoma.fr' ||
    host === 'www.codebytoma.fr' ||
    host === 'protocols.codebytoma.fr' ||
    host === 'assistant.codebytoma.fr';
  if (!allowed) return null;

  // Drop credentials / fragments that could confuse clients
  parsed.username = '';
  parsed.password = '';
  parsed.hash = '';
  return parsed.toString();
}

export function sanitizeSources(
  sources: Array<{ title: string; url: string }>,
): Array<{ title: string; url: string }> {
  const out: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  for (const s of sources) {
    const url = sanitizeSourceUrl(s.url);
    if (!url) continue;
    const title = sanitizeAssistantText(s.title).slice(0, 120) || 'Source';
    const key = `${title}|${url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, url });
  }
  return out.slice(0, 8);
}
