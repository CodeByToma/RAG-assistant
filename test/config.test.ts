import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig, resetConfigCache } from '../src/config.js';

describe('config', () => {
  afterEach(() => {
    resetConfigCache();
    process.env.NODE_ENV = 'test';
    process.env.LLM_API_KEY = 'test-key';
    process.env.VISITOR_HASH_SECRET = 'test-visitor-secret-32chars-min';
    process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
  });

  it('requires secrets in production', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        LLM_API_KEY: '',
        VISITOR_HASH_SECRET: '',
        ALLOWED_ORIGINS: '',
      } as NodeJS.ProcessEnv),
    ).toThrow(/Invalid environment/);
  });

  it('allows missing LLM key in test', () => {
    const cfg = loadConfig({
      NODE_ENV: 'test',
      ALLOWED_ORIGINS: 'http://localhost:3000',
      VISITOR_HASH_SECRET: 'test-visitor-secret-32chars-min',
    } as NodeJS.ProcessEnv);
    expect(cfg.RAG_MODE).toBe('optimized');
  });
});
