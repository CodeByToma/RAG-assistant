import { describe, expect, it } from 'vitest';
import { RateLimiter } from '../src/security/rate-limit.js';
import { extractClientIp, hashVisitorId } from '../src/security/visitor.js';

describe('rate limit', () => {
  it('enforces per-minute limit and Retry-After', () => {
    const rl = new RateLimiter(2, 100, 1000);
    const t0 = 1_000_000;
    expect(rl.check('v1', t0).ok).toBe(true);
    expect(rl.check('v1', t0 + 1).ok).toBe(true);
    const blocked = rl.check('v1', t0 + 2);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe('minute');
      expect(blocked.retryAfterSec).toBeGreaterThan(0);
    }
  });

  it('enforces per-day and global caps', () => {
    const rl = new RateLimiter(100, 2, 3);
    const t0 = 2_000_000;
    expect(rl.check('a', t0).ok).toBe(true);
    expect(rl.check('a', t0 + 1).ok).toBe(true);
    const day = rl.check('a', t0 + 2);
    expect(day.ok).toBe(false);
    if (!day.ok) expect(day.reason).toBe('day');

    const rl2 = new RateLimiter(100, 100, 2);
    expect(rl2.check('x', t0).ok).toBe(true);
    expect(rl2.check('y', t0 + 1).ok).toBe(true);
    const g = rl2.check('z', t0 + 2);
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.reason).toBe('global');
  });

  it('cleans expired entries', () => {
    const rl = new RateLimiter(10, 10, 100);
    const t0 = 3_000_000;
    rl.check('old', t0);
    expect(rl.size()).toBe(1);
    rl.forceCleanup(t0 + 86_400_000 + 1);
    expect(rl.size()).toBe(0);
  });
});

describe('visitor ip', () => {
  it('uses X-Real-IP only when trustProxy', () => {
    expect(
      extractClientIp({ 'x-real-ip': '203.0.113.9' }, '10.0.0.1', true),
    ).toBe('203.0.113.9');
    expect(
      extractClientIp({ 'x-real-ip': '203.0.113.9' }, '10.0.0.1', false),
    ).toBe('10.0.0.1');
  });

  it('hashes stably without exposing IP', () => {
    const h = hashVisitorId('203.0.113.9', 'secret');
    expect(h).toHaveLength(32);
    expect(h).not.toContain('203');
  });
});
