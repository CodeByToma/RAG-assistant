import { beforeAll, describe, expect, it, vi } from 'vitest';

const sentryMocks = vi.hoisted(() => ({
  setConversationId: vi.fn(),
  setUser: vi.fn(),
  captureException: vi.fn(),
}));

const runChatMock = vi.hoisted(() =>
  vi.fn(async (input: { conversationId: string }) => ({
    answer: 'Création offerte, puis 49 €/mois, engagement de 12 mois. Source: offres.',
    sources: [{ title: 'Offres', url: 'https://codebytoma.fr/offres' }],
    conversationId: input.conversationId,
    guardrail: 'ok' as const,
    steps: 1,
    toolErrors: 0,
    offerToolCalled: true,
  })),
);

vi.mock('@sentry/node', () => ({
  setConversationId: sentryMocks.setConversationId,
  setUser: sentryMocks.setUser,
  captureException: sentryMocks.captureException,
  startSpan: async (_opts: unknown, fn: (span: unknown) => unknown) => fn({}),
  getActiveSpan: () => undefined,
  init: () => undefined,
}));

vi.mock('../src/agent/run-chat.js', async () => {
  const actual = await vi.importActual<typeof import('../src/agent/run-chat.js')>(
    '../src/agent/run-chat.js',
  );
  return {
    ...actual,
    runChat: runChatMock,
  };
});

import { runChat } from '../src/agent/run-chat.js';
import { loadConfig, resetConfigCache } from '../src/config.js';
import { loadIndex } from '../src/rag/search.js';
import { RateLimiter } from '../src/security/rate-limit.js';
import { createApp } from '../src/server.js';

const conversationId = '550e8400-e29b-41d4-a716-446655440000';

describe('CORS + /api/chat', () => {
  beforeAll(() => {
    resetConfigCache();
    loadConfig();
    loadIndex();
  });

  it('allows listed origin and rejects others on preflight', async () => {
    const app = createApp({ limiter: new RateLimiter(100, 100, 1000) });
    const ok = await app.request('/api/chat', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://codebytoma.fr',
        'Access-Control-Request-Method': 'POST',
      },
    });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://codebytoma.fr');

    const bad = await app.request('/api/chat', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example',
        'Access-Control-Request-Method': 'POST',
      },
    });
    expect(bad.headers.get('access-control-allow-origin')).toBeFalsy();
  });

  it('returns health ok', async () => {
    const app = createApp();
    const res = await app.request('/api/health');
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('chats end-to-end with mocked runChat and sets conversation id before runChat', async () => {
    sentryMocks.setConversationId.mockClear();
    runChatMock.mockClear();

    const app = createApp({ limiter: new RateLimiter(100, 100, 1000) });
    const res = await app.request('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://codebytoma.fr',
      },
      body: JSON.stringify({
        message: 'Combien coûte un site vitrine ?',
        history: [],
        conversationId,
        locale: 'fr',
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { answer: string };
    expect(body.answer).toMatch(/49/);
    expect(sentryMocks.setConversationId).toHaveBeenCalledWith(conversationId);
    expect(runChat).toHaveBeenCalled();
    expect(sentryMocks.setConversationId.mock.invocationCallOrder[0]!).toBeLessThan(
      runChatMock.mock.invocationCallOrder[0]!,
    );
  });
});
