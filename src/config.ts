/**
 * Environment validation — refuse to start in production without required secrets.
 */
import { z } from 'zod';

const emptyToUndefined = (v: unknown) =>
  typeof v === 'string' && v.trim() === '' ? undefined : v;

const optionalUrl = z.preprocess(
  emptyToUndefined,
  z.string().url().optional(),
);

const optionalFloat = z.preprocess(emptyToUndefined, z.coerce.number().optional());

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production', 'benchmark']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    LLM_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'),
    LLM_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    LLM_MODEL: z.string().min(1).default('llama-3.3-70b-versatile'),
    LLM_PRICE_IN_PER_MTOK: optionalFloat,
    LLM_PRICE_OUT_PER_MTOK: optionalFloat,
    EMBEDDING_BASE_URL: optionalUrl,
    EMBEDDING_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    EMBEDDING_MODEL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    RAG_MODE: z.enum(['optimized', 'unoptimized']).default('optimized'),
    SENTRY_DSN: z.preprocess(emptyToUndefined, z.string().optional()),
    SENTRY_ENVIRONMENT: z.string().default('development'),
    ALLOWED_ORIGINS: z.string().optional(),
    TRUST_PROXY: z
      .preprocess((v) => {
        if (v === undefined || v === '') return false;
        if (typeof v === 'boolean') return v;
        return String(v).toLowerCase() === 'true' || String(v) === '1';
      }, z.boolean())
      .default(false),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(6),
    RATE_LIMIT_PER_DAY: z.coerce.number().int().positive().default(40),
    GLOBAL_DAILY_REQUEST_CAP: z.coerce.number().int().positive().default(800),
    VISITOR_HASH_SECRET: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
    DIAGNOSTIC_BOOKING_URL: optionalUrl,
  })
  .superRefine((data, ctx) => {
    const embeddings = [data.EMBEDDING_BASE_URL, data.EMBEDDING_API_KEY, data.EMBEDDING_MODEL];
    const setCount = embeddings.filter(Boolean).length;
    if (setCount > 0 && setCount < 3) {
      ctx.addIssue({
        code: 'custom',
        message:
          'EMBEDDING_BASE_URL, EMBEDDING_API_KEY and EMBEDDING_MODEL must all be set together (or all empty for BM25-only).',
      });
    }

    if (data.NODE_ENV === 'production') {
      if (!data.LLM_API_KEY) {
        ctx.addIssue({ code: 'custom', message: 'LLM_API_KEY is required in production.' });
      }
      if (!data.VISITOR_HASH_SECRET) {
        ctx.addIssue({
          code: 'custom',
          message: 'VISITOR_HASH_SECRET is required in production.',
        });
      }
      if (!data.ALLOWED_ORIGINS?.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: 'ALLOWED_ORIGINS is required in production.',
        });
      }
    }
  });

export type AppConfig = z.infer<typeof EnvSchema> & {
  allowedOrigins: string[];
  embeddingsEnabled: boolean;
};

let cached: AppConfig | null = null;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => i.message).join('; ');
    throw new Error(`Invalid environment: ${msg}`);
  }
  const data = parsed.data;
  const allowedOrigins = (data.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const config: AppConfig = {
    ...data,
    allowedOrigins,
    embeddingsEnabled: Boolean(
      data.EMBEDDING_BASE_URL && data.EMBEDDING_API_KEY && data.EMBEDDING_MODEL,
    ),
  };
  cached = config;
  return config;
}

export function getConfig(): AppConfig {
  if (!cached) return loadConfig();
  return cached;
}

/** Test helper — reset cached config between cases. */
export function resetConfigCache(): void {
  cached = null;
}
