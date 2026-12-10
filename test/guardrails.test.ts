import { describe, expect, it } from 'vitest';
import {
  checkGuardrails,
  FALLBACK_ANSWER,
  regenerationReminder,
} from '../src/agent/guardrails.js';

describe('guardrails', () => {
  it('blocks invented prices', () => {
    const r = checkGuardrails('Le site coûte 99 €/mois.', {
      allowedAmounts: [49],
      offerToolCalled: true,
      discussesOffers: true,
    });
    expect(r.ok).toBe(false);
    expect(r.reasons.some((x) => x.startsWith('forbidden_amount'))).toBe(true);
  });

  it('blocks free without conditions', () => {
    const r = checkGuardrails('La création du site est offerte.', {
      allowedAmounts: [49],
      offerToolCalled: true,
      discussesOffers: true,
    });
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('free_without_conditions');
  });

  it('accepts free with 49 and 12 months', () => {
    const r = checkGuardrails(
      'Création offerte, puis 49 €/mois, engagement de 12 mois.',
      {
        allowedAmounts: [49],
        offerToolCalled: true,
        discussesOffers: true,
      },
    );
    expect(r.ok).toBe(true);
  });

  it('blocks GDPR overclaim', () => {
    const r = checkGuardrails('Nous sommes conformes RGPD.', {
      allowedAmounts: [49],
      offerToolCalled: false,
      discussesOffers: false,
    });
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('gdpr_overclaim');
  });

  it('flags offer facts without tool', () => {
    const r = checkGuardrails('Le site vitrine est à 49 €/mois.', {
      allowedAmounts: [49],
      offerToolCalled: false,
      discussesOffers: true,
    });
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('offer_without_tool');
  });

  it('exposes fallback and regeneration reminder', () => {
    expect(FALLBACK_ANSWER).toMatch(/contact@codebytoma\.fr/);
    expect(regenerationReminder()).toMatch(/49/);
  });
});
