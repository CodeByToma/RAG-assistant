/**
 * Optional embeddings via OpenAI-compatible providers (not available on Groq by default).
 */
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { embed } from 'ai';
import { getConfig } from '../config.js';

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function embedQuery(text: string): Promise<number[] | null> {
  const cfg = getConfig();
  if (!cfg.embeddingsEnabled) return null;

  const provider = createOpenAICompatible({
    name: 'embeddings',
    baseURL: cfg.EMBEDDING_BASE_URL!,
    apiKey: cfg.EMBEDDING_API_KEY!,
  });

  const { embedding } = await embed({
    model: provider.textEmbeddingModel(cfg.EMBEDDING_MODEL!),
    value: text,
    // Telemetry is picked up by Sentry vercelAIIntegration when tracing is on.
    telemetry: { isEnabled: true, functionId: 'codebytoma-embed-query' },
  });
  return embedding;
}
