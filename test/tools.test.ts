import { describe, expect, it } from 'vitest';
import {
  getOfferDetailsPayload,
  normalizeOfferId,
} from '../src/agent/tools.js';

describe('offer tools', () => {
  it('normalizes aliases', () => {
    expect(normalizeOfferId('site')).toBe('site-vitrine');
    expect(normalizeOfferId('vitrine')).toBe('site-vitrine');
    expect(normalizeOfferId('IA')).toBe('integration-ia');
    expect(normalizeOfferId('AI')).toBe('integration-ia');
    expect(normalizeOfferId('audit')).toBe('audit-gratuit');
  });

  it('optimized mode returns structured unknown_offer', () => {
    const r = getOfferDetailsPayload('not-a-real-offer', 'optimized');
    expect(r).toMatchObject({ error: 'unknown_offer' });
    expect((r as { allowed: string[] }).allowed).toContain('site-vitrine');
  });

  it('optimized enum path returns site-vitrine details', () => {
    const r = getOfferDetailsPayload('création de site', 'optimized') as unknown as {
      id: string;
      price: { monthlyEur: number };
    };
    expect(r.id).toBe('site-vitrine');
    expect(r.price.monthlyEur).toBe(49);
  });

  it('unoptimized throws on unknown offer', () => {
    expect(() => getOfferDetailsPayload('vitrine', 'unoptimized')).toThrow(/Offer not found/);
  });

  it('unoptimized accepts exact id', () => {
    const r = getOfferDetailsPayload('site-vitrine', 'unoptimized') as { id: string };
    expect(r.id).toBe('site-vitrine');
  });
});
