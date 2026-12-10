/**
 * Output guardrails — block invented prices, incomplete "free" claims, GDPR overclaims.
 */

export type GuardrailStatus = 'ok' | 'regenerated' | 'blocked';

export type GuardrailCheck = {
  ok: boolean;
  reasons: string[];
};

const MONEY_RE = /(?:€|\$|eur(?:o)?s?|dollars?)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:€|\$|eur(?:o)?s?|dollars?)/gi;
const GDPR_RE = /conforme[s]?\s+rgpd|rgpd[\s-]*compliant|gdpr\s+compliant/i;
const FREE_SITE_RE =
  /\b(cr[eé]ation\s+)?(offerte|gratuit(?:e|es)?|free)\b/i;

export function extractEuroAmounts(text: string): number[] {
  const amounts: number[] = [];
  const re = new RegExp(MONEY_RE.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = (m[1] ?? m[2] ?? '').replace(',', '.');
    const n = Number(raw);
    if (!Number.isNaN(n)) amounts.push(n);
  }
  return amounts;
}

export function checkGuardrails(
  answer: string,
  opts: {
    allowedAmounts: number[];
    offerToolCalled: boolean;
    discussesOffers: boolean;
  },
): GuardrailCheck {
  const reasons: string[] = [];
  const amounts = extractEuroAmounts(answer);
  const allowed = new Set(opts.allowedAmounts.length ? opts.allowedAmounts : [49]);

  for (const a of amounts) {
    if (!allowed.has(a)) {
      reasons.push(`forbidden_amount:${a}`);
    }
  }

  if (FREE_SITE_RE.test(answer) && /site|vitrine|cr[eé]ation|website|showcase/i.test(answer)) {
    const has49 = /\b49\b/.test(answer);
    const has12 = /\b12\s*mois\b|\b12\s*month/i.test(answer);
    if (!has49 || !has12) {
      reasons.push('free_without_conditions');
    }
  }

  if (GDPR_RE.test(answer)) {
    reasons.push('gdpr_overclaim');
  }

  if (opts.discussesOffers && !opts.offerToolCalled) {
    // Soft: only if answer looks like pricing facts
    if (amounts.length > 0 || /engagement|devis|€|\$|\/mois|\/month/i.test(answer)) {
      reasons.push('offer_without_tool');
    }
  }

  return { ok: reasons.length === 0, reasons };
}

export function looksLikeOfferQuestion(message: string): boolean {
  return /prix|co[uû]t|tarif|combien|price|cost|how much|engagement|mois|month|offert|gratuit|free|devis|quote|vitrine|site|ia|ai|audit/i.test(
    message,
  );
}

export const FALLBACK_ANSWER =
  'Je préfère vous laisser en parler directement avec Toma : audit gratuit de 20 min, contact@codebytoma.fr. / I’d rather let you talk with Toma directly: free 20-min diagnostic, contact@codebytoma.fr.';

export function regenerationReminder(): string {
  return (
    'CORRECTION OBLIGATOIRE: ne cite aucun montant autre que 49 € pour le site vitrine; ' +
    'si tu dis « offerte/gratuit », ajoute « puis 49 €/mois, engagement de 12 mois »; ' +
    'n’écris jamais « conforme RGPD »; pour les offres, base-toi uniquement sur get_offer_details.'
  );
}
