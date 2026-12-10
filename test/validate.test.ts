import { describe, expect, it } from 'vitest';
import { parseChatBody } from '../src/security/validate.js';

const goodId = '550e8400-e29b-41d4-a716-446655440000';

describe('chat validation', () => {
  it('accepts a valid body', () => {
    const r = parseChatBody({
      message: 'Bonjour',
      history: [],
      conversationId: goodId,
    });
    expect(r.ok).toBe(true);
  });

  it('rejects unknown fields', () => {
    const r = parseChatBody({
      message: 'Bonjour',
      history: [],
      conversationId: goodId,
      mode: 'unoptimized',
    });
    expect(r.ok).toBe(false);
  });

  it('rejects invalid UUID', () => {
    const r = parseChatBody({
      message: 'Bonjour',
      history: [],
      conversationId: 'not-a-uuid',
    });
    expect(r.ok).toBe(false);
  });

  it('rejects oversized history', () => {
    const history = Array.from({ length: 9 }, () => ({
      role: 'user' as const,
      content: 'x',
    }));
    const r = parseChatBody({ message: 'Hi', history, conversationId: goodId });
    expect(r.ok).toBe(false);
  });

  it('rejects control characters', () => {
    const r = parseChatBody({
      message: 'Hello\u0000world',
      history: [],
      conversationId: goodId,
    });
    expect(r.ok).toBe(false);
  });
});
